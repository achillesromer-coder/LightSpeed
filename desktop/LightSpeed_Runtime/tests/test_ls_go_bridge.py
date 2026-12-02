from __future__ import annotations

import importlib.util
import json
import os
import sqlite3
import sys
import tracemalloc
import types
from contextlib import contextmanager
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

RUNTIME_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RUNTIME_ROOT))

from lightspeed_runtime import ls_go_bridge
from lightspeed_runtime.floor_bridges import NeoAchillesBridge
from lightspeed_runtime.project_pipeline import ProjectPipeline
from lightspeed_runtime.representation_edge import FEATURE_FLAG, RepresentationEdgeStore


def test_legacy_agent_surface_redirects_to_integrated_system_view(tmp_path):
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    response = client.get("/ls-go/agents", follow_redirects=False)

    assert response.status_code == 307
    assert response.headers["location"] == "http://127.0.0.1:4173/?view=system"


def test_allowed_origins_accepts_exact_https_private_relay(monkeypatch):
    monkeypatch.setenv(
        "LIGHTSPEED_GO_ALLOWED_ORIGINS",
        "https://desktop.example.test, https://desktop.example.test/",
    )

    origins = ls_go_bridge._allowed_origins()

    assert origins.count("https://desktop.example.test") == 1
    assert "http://127.0.0.1:4173" in origins


@pytest.mark.parametrize(
    "origin",
    [
        "*",
        "http://desktop.example.test",
        "https://owner:secret@desktop.example.test",
        "https://desktop.example.test/api",
        "https://desktop.example.test?mode=owner",
    ],
)
def test_allowed_origins_rejects_unsafe_remote_values(monkeypatch, origin):
    monkeypatch.setenv("LIGHTSPEED_GO_ALLOWED_ORIGINS", origin)

    with pytest.raises(ValueError):
        ls_go_bridge._allowed_origins()


@pytest.mark.parametrize(
    ("credential", "origins", "expected"),
    [
        ({"configured": True, "must_change": False}, [], "local_only"),
        (
            {"configured": True, "must_change": True},
            ["https://desktop.example.test"],
            "credential_gate",
        ),
        (
            {"configured": True, "must_change": False},
            ["https://desktop.example.test"],
            "ready_for_private_relay_verification",
        ),
    ],
)
def test_remote_access_status_preserves_verification_boundary(
    credential, origins, expected
):
    status = ls_go_bridge._remote_access_status(credential, origins)

    assert status["state"] == expected
    assert status["off_device_verified"] is False
    assert status["public_direct_execution"] is False


@pytest.mark.parametrize(
    "launch_state",
    [
        "private_soft_cognigrex_active",
        "sandbox_soft_launch_active",
        "gate_released_cognigrex_operations_active",
    ],
)
def test_current_go_authority_contract_accepts_released_private_states(
    tmp_path, launch_state
):
    config = tmp_path / "config"
    config.mkdir()
    (config / "operator_approval_manifest.json").write_text(
        json.dumps(
            {
                "approvals": {"ls_go_queue": True},
                "gate_release": {
                    "release_id": "GO-GATE-TEST-001",
                    "source": "OWNER-TEST-001",
                },
            }
        ),
        encoding="utf-8",
    )
    (config / "launch_control.json").write_text(
        json.dumps(
            {
                "control_id": "CORE-TEST-001",
                "gate": "PRIVATE-SOFT-LAUNCH",
                "state": launch_state,
            }
        ),
        encoding="utf-8",
    )

    contract = ls_go_bridge._current_go_authority_contract(tmp_path)

    assert contract["approval_or_hold_state"] == "approved"
    assert "private local review queue" in contract["authorised_scope"]
    assert "public publish" in contract["prohibited_scope"]


def test_current_go_authority_contract_rejects_unreleased_state(tmp_path):
    config = tmp_path / "config"
    config.mkdir()
    (config / "operator_approval_manifest.json").write_text(
        json.dumps(
            {
                "approvals": {"ls_go_queue": True},
                "gate_release": {
                    "release_id": "GO-GATE-TEST-001",
                    "source": "OWNER-TEST-001",
                },
            }
        ),
        encoding="utf-8",
    )
    (config / "launch_control.json").write_text(
        json.dumps(
            {
                "control_id": "CORE-TEST-001",
                "gate": "PRIVATE-SOFT-LAUNCH",
                "state": "hold",
            }
        ),
        encoding="utf-8",
    )

    contract = ls_go_bridge._current_go_authority_contract(tmp_path)

    assert contract["approval_or_hold_state"] == "hold"
    assert contract["authorised_scope"] == "none"


def test_neo_operator_approval_forwards_authority_contract() -> None:
    observed: dict = {}

    class RuntimeStub:
        def approve_workspace_action(self, *args, **kwargs):
            observed["args"] = args
            observed["kwargs"] = kwargs
            return {"approval_state": "approved"}

    bridge = object.__new__(NeoAchillesBridge)
    bridge.runtime = RuntimeStub()
    authority = {
        "canonical_gate_id": "GO-GATE-TEST-001",
        "owner_decision_ref": "OWNER-TEST-001",
        "core_acceptance_ref": "CORE-TEST-001",
        "approval_or_hold_state": "approve",
        "authorised_scope": "private deterministic test only",
        "prohibited_scope": "deployment and publication",
    }

    result = bridge.approve_operator_action(
        "workspace-test",
        "action-test",
        audit_ref="audit-test",
        authority_contract=authority,
    )

    assert result["approval_state"] == "approved"
    assert observed["args"] == ("workspace-test", "Romer", "action-test")
    assert observed["kwargs"]["audit_ref"] == "audit-test"
    assert observed["kwargs"]["authority_contract"] == authority


def test_80pct_cpu_profile_preserves_singleton_background_work() -> None:
    policy_path = (
        RUNTIME_ROOT.parent
        / "Desktop_Hooks"
        / "LightSpeed"
        / "config"
        / "host_runtime_policy.json"
    )
    limits = json.loads(policy_path.read_text(encoding="utf-8"))["runtime_limits"]

    assert limits["cognigrex_speed_percent"] == 80
    assert limits["max_total_host_cpu_percent"] == 80
    assert limits["cpu_dispatch_resume_percent"] == 70
    assert limits["mobile_handoff_required"] is False
    assert limits["cpu_limit_authority"] == "ADMISSION_ONLY_UNTIL_WINDOWS_PROCESS_GROUP_HARD_CAP_VERIFIED"
    assert limits["max_background_queue_workers"] == 1
    assert limits["max_concurrent_ollama_jobs"] == 1
    assert limits["max_floor_boot_parallelism"] == 2
    assert limits["merovingian_interval_seconds"] == 120
    assert limits["watchdog_interval_minutes"] == 10


def test_watchdog_accepts_canonical_junction_alias(monkeypatch) -> None:
    watchdog_path = Path(r"D:\LightSpeed\Automation\ensure_cognigrex_local_stack.py")
    if not watchdog_path.is_file():
        pytest.skip("local LightSpeed watchdog is not installed on this host")
    spec = importlib.util.spec_from_file_location("ensure_cognigrex_local_stack", watchdog_path)
    assert spec is not None and spec.loader is not None
    watchdog = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(watchdog)
    monkeypatch.setattr(watchdog.os.path, "samefile", lambda left, right: True)

    assert watchdog.paths_refer_to_same_location(
        Path(r"D:\LightSpeed\App"),
        Path(r"C:\LightSpeed_Consolidated\Desktop_Hooks\LightSpeed"),
    )


def command_payload(**overrides):
    payload = {
        "schema_version": "lightspeed-go-command-v1",
        "command_id": "LSGO-TEST-001",
        "created_utc": "2026-07-19T00:00:00Z",
        "source": "LS GO",
        "title": "Test command",
        "instruction": "Create a reviewed implementation receipt.",
        "target_floor": "Smith",
        "oversight_floor": "Achilles",
        "priority": "normal",
        "execution_mode": "review",
        "proof_required": True,
        "public_safe": True,
        "canonical_gate_id": "GO-GATE-TEST-001",
        "owner_decision_ref": "OWNER-TEST-001",
        "core_acceptance_ref": "CORE-TEST-001",
        "approval_or_hold_state": "approve",
        "authorised_scope": "Smith local review queue",
        "prohibited_scope": "deployment, publication, destructive filesystem changes",
        "requested_scope": "Smith local review queue",
    }
    payload.update(overrides)
    return payload


def rfs_emff_action_payload(**overrides):
    payload = {
        "schema_version": "lightspeed-rfs-emff-sweep-request-v1",
        "base_case": {
            "rfs": {
                "frequency_hz": 10.0,
                "displacement_amplitude_m": 0.001,
                "particle_diameter_m": 0.001,
                "particle_density_kg_m3": 7800.0,
            }
        },
        "axes": [
            {"path": "rfs.frequency_hz", "values": [10.0, 20.0]},
        ],
    }
    payload.update(overrides)
    return payload


def install_command_identity_schema(connection) -> None:
    connection.executescript(
        """
        CREATE TABLE IF NOT EXISTS ls_go_command_identities (
            command_id TEXT PRIMARY KEY,
            canonical_payload_sha256 TEXT NOT NULL,
            queue_state TEXT NOT NULL DEFAULT 'indexed',
            queue_occurrence_count INTEGER NOT NULL DEFAULT 0,
            first_queue_offset INTEGER,
            last_queue_offset INTEGER,
            task_id INTEGER,
            job_id INTEGER,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS ls_go_command_queue_state (
            queue_key TEXT PRIMARY KEY,
            queue_path TEXT NOT NULL,
            device INTEGER,
            inode INTEGER,
            indexed_offset INTEGER NOT NULL DEFAULT 0,
            observed_size INTEGER NOT NULL DEFAULT 0,
            observed_mtime_ns INTEGER NOT NULL DEFAULT 0,
            complete INTEGER NOT NULL DEFAULT 0,
            updated_at TEXT NOT NULL
        );
        """
    )


class CommandFixtureDatabase:
    def __init__(self, path: Path, *, install_identity: bool = True):
        self.path = path
        with self.get_connection() as connection:
            connection.executescript(
                """
                CREATE TABLE tasks (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT,
                    description TEXT,
                    project_id TEXT,
                    status TEXT,
                    priority TEXT,
                    created_at TEXT,
                    updated_at TEXT,
                    metadata_json TEXT
                );
                CREATE TABLE jobs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    job_type TEXT,
                    task_id INTEGER,
                    status TEXT,
                    params_json TEXT
                );
                """
            )
            if install_identity:
                install_command_identity_schema(connection)

    @contextmanager
    def get_connection(self):
        connection = sqlite3.connect(self.path, timeout=10, check_same_thread=False)
        connection.row_factory = sqlite3.Row
        try:
            yield connection
            connection.commit()
        except Exception:
            connection.rollback()
            raise
        finally:
            connection.close()


def configure_shell(root: Path) -> Path:
    (root / "config").mkdir(parents=True)
    (root / "Z Axis" / "Z-4_Merovingian" / "data" / "runtime_exports").mkdir(parents=True)
    project = root / "Z Axis" / "Z+1_Architect" / "projects" / "Project Alpha"
    project.mkdir(parents=True)
    (project / "README.md").write_text("# Project Alpha\n", encoding="utf-8")
    (project / "receipt.json").write_text('{"status":"pass"}\n', encoding="utf-8")
    (project / ".env").write_text("SECRET=not-copied\n", encoding="utf-8")
    config = {
        "project_roots": [
            {
                "root_id": "architect-canonical",
                "path": "Z Axis/Z+1_Architect/projects",
                "authority": "canonical",
                "writable": True,
            }
        ],
        "go_review": {
            "queue_path": "Z Axis/Z-4_Merovingian/data/runtime_exports/go_review_queue.jsonl",
            "decision_path": "Z Axis/Z-4_Merovingian/data/runtime_exports/go_review_decisions.jsonl",
            "allowed_decisions": ["approve", "hold", "reject"],
        },
        "drive_writeback": {
            "local_fallback_path": "Z Axis/Z-4_Merovingian/data/runtime_exports/drive_outbox",
            "max_artifact_files": 10,
            "max_artifact_total_bytes": 1048576,
            "max_single_artifact_bytes": 524288,
            "blocked_artifact_patterns": [".env", "*.pem", "*.key"],
        },
    }
    (root / "config" / "project_routing.json").write_text(json.dumps(config), encoding="utf-8")
    return project


def healthy_pipeline(monkeypatch) -> None:
    monkeypatch.setattr(
        ProjectPipeline,
        "latest_snapshot",
        lambda self: {
            "health": {
                "status": "pass",
                "services": {"database": True, "event_bus": True, "storage": True},
                "details": {"drive_writeback": {"path": str(self.runtime_exports), "mode": "test"}},
                "errors": [],
            },
            "summary": {},
            "cleanup_summary": {"candidate_count": 0, "automatic_deletion": False},
        },
    )


def test_temp_bridge_does_not_initialize_ambient_merovingian_services(tmp_path, monkeypatch):
    calls: list[str] = []
    ambient_core = types.ModuleType("core")
    ambient_core.__path__ = []
    ambient_services = types.ModuleType("core.services")

    def initialize_services():
        calls.append("initialized")
        return {"database": object(), "storage": object()}

    ambient_services.initialize_services = initialize_services
    monkeypatch.setitem(sys.modules, "core", ambient_core)
    monkeypatch.setitem(sys.modules, "core.services", ambient_services)

    assert ls_go_bridge._try_get_services(tmp_path) == (None, None)
    assert calls == []


def test_bridge_rejects_core_services_outside_embedded_merovingian_root(
    tmp_path, monkeypatch
):
    embedded_services = (
        tmp_path / "Z Axis" / "Z-4_Merovingian" / "core" / "services"
    )
    embedded_services.mkdir(parents=True)
    ambient_services_file = tmp_path / "ambient" / "core" / "services" / "__init__.py"
    ambient_services_file.parent.mkdir(parents=True)
    ambient_services_file.write_text("# wrong runtime\n", encoding="utf-8")

    calls: list[str] = []
    ambient_services = types.ModuleType("core.services")
    ambient_services.__file__ = str(ambient_services_file)

    def initialize_services():
        calls.append("initialized")
        return {"database": object(), "storage": object()}

    ambient_services.initialize_services = initialize_services
    monkeypatch.setattr(
        ls_go_bridge.importlib,
        "import_module",
        lambda module_name: ambient_services,
    )

    assert ls_go_bridge._try_get_services(tmp_path) == (None, None)
    assert calls == []


def test_bridge_initializes_core_services_from_embedded_merovingian_root(
    tmp_path, monkeypatch
):
    embedded_services_file = (
        tmp_path
        / "Z Axis"
        / "Z-4_Merovingian"
        / "core"
        / "services"
        / "__init__.py"
    )
    embedded_services_file.parent.mkdir(parents=True)
    embedded_services_file.write_text("# canonical runtime\n", encoding="utf-8")

    expected_db = object()
    expected_storage = object()
    embedded_services = types.ModuleType("core.services")
    embedded_services.__file__ = str(embedded_services_file)
    embedded_services.initialize_services = lambda: {
        "database": expected_db,
        "storage": expected_storage,
    }
    monkeypatch.setattr(
        ls_go_bridge.importlib,
        "import_module",
        lambda module_name: embedded_services,
    )

    assert ls_go_bridge._try_get_services(tmp_path) == (
        expected_db,
        expected_storage,
    )


def test_bridge_applies_command_identity_schema_only_through_authorized_gate(
    tmp_path, monkeypatch
):
    configure_shell(tmp_path)

    class MigrationDatabase:
        def __init__(self):
            self.calls = 0

        def ensure_ls_go_command_identity_schema(self):
            self.calls += 1

    database = MigrationDatabase()
    monkeypatch.setattr(
        ls_go_bridge,
        "_try_get_services",
        lambda _root: (database, object()),
    )

    ls_go_bridge.create_app(tmp_path)
    assert database.calls == 0

    (tmp_path / "config" / "launch_control.json").write_text(
        json.dumps(
            {
                "manual_gates": [
                    {
                        "gate_id": "canonical_queue_indexes",
                        "state": "operator_authorized",
                    }
                ]
            }
        ),
        encoding="utf-8",
    )
    ls_go_bridge.create_app(tmp_path)
    assert database.calls == 1


def test_persistent_command_index_startup_does_not_scan_million_entry_queue(tmp_path):
    queue_path = tmp_path / "ls_go_command_queue.jsonl"
    queue_path.write_bytes(b"{}\n" * 1_000_000)

    class NoStartupDatabaseAccess:
        def get_connection(self):
            raise AssertionError("index construction accessed the database")

    tracemalloc.start()
    index = ls_go_bridge._PersistentCommandEnvelopeIndex(
        NoStartupDatabaseAccess(),
        queue_path,
    )
    _, peak = tracemalloc.get_traced_memory()
    tracemalloc.stop()

    assert index.path == queue_path
    assert peak < 256 * 1024


def test_persistent_command_index_is_bounded_restartable_and_preserves_mtime(tmp_path):
    queue_path = tmp_path / "ls_go_command_queue.jsonl"
    historical = [
        command_payload(command_id=f"LSGO-HISTORY-{index:04d}")
        for index in range(300)
    ]
    queue_path.write_bytes(
        b"".join(
            json.dumps(record, sort_keys=True).encode("utf-8") + b"\n"
            for record in historical
        )
    )
    initial_mtime_ns = queue_path.stat().st_mtime_ns
    database = CommandFixtureDatabase(tmp_path / "identity.db")
    index = ls_go_bridge._PersistentCommandEnvelopeIndex(database, queue_path)
    index.SCAN_BYTES = 4096

    pending_count = 0
    while True:
        try:
            index.synchronize()
            break
        except ls_go_bridge.CommandQueueIndexPreparing:
            pending_count += 1
            assert pending_count < 100
    assert pending_count > 1
    assert queue_path.stat().st_mtime_ns == initial_mtime_ns
    with database.get_connection() as connection:
        count = connection.execute(
            "SELECT COUNT(*) FROM ls_go_command_identities"
        ).fetchone()[0]
        state = connection.execute(
            "SELECT indexed_offset, complete FROM ls_go_command_queue_state"
        ).fetchone()
    assert count == 300
    assert state[0] == queue_path.stat().st_size
    assert state[1] == 1

    restarted = ls_go_bridge._PersistentCommandEnvelopeIndex(database, queue_path)
    assert restarted.synchronize()["scanned_bytes"] == 0
    appended = command_payload(command_id="LSGO-APPENDED-0001")
    with queue_path.open("ab") as stream:
        stream.write(json.dumps(appended, sort_keys=True).encode("utf-8") + b"\n")
    appended_mtime_ns = queue_path.stat().st_mtime_ns
    restarted.synchronize()
    with database.get_connection() as connection:
        found = connection.execute(
            "SELECT canonical_payload_sha256, queue_occurrence_count "
            "FROM ls_go_command_identities WHERE command_id = ?",
            ("LSGO-APPENDED-0001",),
        ).fetchone()
    assert found[0] == ls_go_bridge._command_payload_sha256(appended)
    assert found[1] == 1
    assert queue_path.stat().st_mtime_ns == appended_mtime_ns



@pytest.mark.parametrize("variant", ["archive", "tampered", "action", "unlinked", "running", "wrong_command"])
def test_persistent_index_legacy_v1_is_archival_only(tmp_path, variant):
    queue_path = tmp_path / "legacy.jsonl"
    database = CommandFixtureDatabase(tmp_path / "identity.db")
    envelope = command_payload(command_id="LSGO-ARCHIVAL-001")
    contract = ls_go_bridge._command_contract(envelope)
    contract.pop("action_type")
    original = ls_go_bridge._canonical_sha256(contract)
    envelope["canonical_payload_sha256"] = original
    if variant == "tampered":
        envelope["instruction"] += " modified"
    if variant == "action":
        envelope["action_type"] = "local_floor_wakeup"
    queue_path.write_text(json.dumps(envelope) + "\n", encoding="utf-8")
    with database.get_connection() as connection:
        status = "running" if variant == "running" else "completed"
        connection.execute("INSERT INTO tasks (id,status) VALUES (1,?)", (status,))
        connection.execute("INSERT INTO jobs (id,task_id,job_type,status,params_json) VALUES (1,1,?,?,?)",
                           ("ls_go_command", status, json.dumps({"command_id": "OTHER" if variant == "wrong_command" else envelope["command_id"]})))
        connection.execute(
            "INSERT INTO ls_go_command_identities (command_id,canonical_payload_sha256,queue_state,task_id,job_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)",
            (envelope["command_id"], original, "queued", 1 if variant != "unlinked" else None,
             1 if variant != "unlinked" else None, "old", "old"),
        )
    index = ls_go_bridge._PersistentCommandEnvelopeIndex(database, queue_path)
    if variant != "archive":
        with pytest.raises(ls_go_bridge.CommandQueueIndexStale):
            index.synchronize()
        return
    assert index.synchronize()["complete"]
    with database.get_connection() as connection:
        row = connection.execute("SELECT canonical_payload_sha256,job_id,task_id FROM ls_go_command_identities").fetchone()
        assert tuple(row) == (original, 1, 1)
        assert connection.execute("SELECT COUNT(*) FROM jobs").fetchone()[0] == 1
        assert connection.execute("SELECT status FROM jobs").fetchone()[0] == "completed"
    assert ls_go_bridge._command_payload_sha256(envelope) != original


def test_persistent_command_index_fails_closed_on_truncation(tmp_path):
    queue_path = tmp_path / "ls_go_command_queue.jsonl"
    original = command_payload(command_id="LSGO-INDEX-BASE")
    queue_path.write_text(json.dumps(original) + "\n", encoding="utf-8")
    database = CommandFixtureDatabase(tmp_path / "identity.db")
    index = ls_go_bridge._PersistentCommandEnvelopeIndex(database, queue_path)
    index.synchronize()
    queue_path.write_bytes(b"")

    with pytest.raises(
        ls_go_bridge.CommandQueueIndexStale,
        match="truncated",
    ):
        index.synchronize()


def test_read_queue_tails_large_ledger_with_byte_and_line_caps(tmp_path, monkeypatch):
    queue_path = ls_go_bridge._queue_path(tmp_path)
    historical = b'{"command_id":"OLD"}\n' * 20_000
    oversized = json.dumps(
        {"command_id": "OVERSIZED", "payload": "x" * 1000}
    ).encode("utf-8") + b"\n"
    recent = b"".join(
        json.dumps({"command_id": f"RECENT-{index}"}).encode("utf-8") + b"\n"
        for index in range(5)
    )
    queue_path.write_bytes(historical + oversized + recent)
    original_mtime_ns = queue_path.stat().st_mtime_ns
    monkeypatch.setattr(ls_go_bridge, "_QUEUE_TAIL_MAX_BYTES", 4096)
    monkeypatch.setattr(ls_go_bridge, "_QUEUE_TAIL_MAX_LINE_BYTES", 512)

    real_open = Path.open
    reads: list[int] = []

    class GuardedReader:
        def __init__(self, stream):
            self.stream = stream

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return self.stream.__exit__(*args)

        def seek(self, *args):
            return self.stream.seek(*args)

        def read(self, size=-1):
            assert 0 <= size <= 4096
            reads.append(size)
            return self.stream.read(size)

    def guarded_open(path, *args, **kwargs):
        stream = real_open(path, *args, **kwargs)
        if path == queue_path and args and args[0] == "rb":
            return GuardedReader(stream)
        return stream

    monkeypatch.setattr(Path, "open", guarded_open)
    rows = ls_go_bridge._read_queue(tmp_path, limit=6)

    identifiers = [row.get("command_id") for row in rows]
    assert identifiers[:5] == [f"RECENT-{index}" for index in reversed(range(5))]
    assert "OVERSIZED" not in identifiers
    assert reads == [4096]
    assert queue_path.stat().st_mtime_ns == original_mtime_ns


def test_legacy_command_lookup_escapes_wildcards_and_remains_bounded(tmp_path):
    database = CommandFixtureDatabase(tmp_path / "lookup.db")
    statements: list[str] = []
    with database.get_connection() as connection:
        for index in range(100):
            connection.execute(
                "INSERT INTO tasks (title, metadata_json, status) VALUES (?, ?, 'pending')",
                (f"decoy-{index}", json.dumps({"command_id": "LSGOXTEST"})),
            )
        target = connection.execute(
            "INSERT INTO tasks (title, metadata_json, status) VALUES (?, ?, 'pending')",
            ("target", json.dumps({"command_id": "LSGO_TEST"})),
        ).lastrowid
        job_id = connection.execute(
            "INSERT INTO jobs (job_type, task_id, status, params_json) "
            "VALUES ('ls_go_command', ?, 'pending', '{}')",
            (target,),
        ).lastrowid
        connection.set_trace_callback(statements.append)
        task, job = ls_go_bridge._find_command_database_state_connection(
            connection,
            "LSGO_TEST",
        )

    assert task["id"] == target
    assert job["job_id"] == job_id
    legacy_queries = [statement for statement in statements if "FROM tasks" in statement]
    assert len(legacy_queries) == 1
    assert "ESCAPE" in legacy_queries[0]
    assert "LIMIT 64" in legacy_queries[0]


@pytest.mark.parametrize(
    "command_id",
    ["LSGO%TEST", "LSGO TEST", "LSGO/TEST", "' OR 1=1 --", "_leading"],
)
def test_legacy_command_lookup_rejects_adversarial_identity(tmp_path, command_id):
    database = CommandFixtureDatabase(tmp_path / "adversarial.db")
    with database.get_connection() as connection:
        with pytest.raises(ValueError, match="command_id must use"):
            ls_go_bridge._find_command_database_state_connection(connection, command_id)


def write_supervisor_lock(root: Path, *, heartbeat: datetime | None = None, pid: int | None = None) -> None:
    runtime_exports = root / "Z Axis" / "Z-4_Merovingian" / "data" / "runtime_exports"
    runtime_exports.mkdir(parents=True, exist_ok=True)
    payload = {
        "schema_version": "lightspeed-merovingian-supervisor-lock-v1",
        "pid": pid or os.getpid(),
        "heartbeat_utc": (heartbeat or datetime.now(timezone.utc)).isoformat(timespec="seconds"),
        "interval_seconds": 60,
        "state": "pass",
    }
    (runtime_exports / "merovingian_supervisor.lock.json").write_text(
        json.dumps(payload), encoding="utf-8"
    )


def test_status_requires_live_merovingian_supervisor(tmp_path, monkeypatch):
    configure_shell(tmp_path)
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (object(), object()))
    healthy_pipeline(monkeypatch)
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    missing = client.get("/api/v1/status").json()
    assert missing["ok"] is False
    assert missing["services"]["merovingian"] is False
    assert missing["merovingian"]["supervisor"]["alive"] is False

    write_supervisor_lock(tmp_path)
    live = client.get("/api/v1/status").json()
    assert live["ok"] is True
    assert live["services"] == {"db": True, "storage": True, "merovingian": True}
    assert live["merovingian"]["supervisor"]["reason"] == "live"
    assert "resources" in live
    assert "agent_floors" in live
    assert "root_resolution" in live["merovingian"]


def test_status_rejects_stale_supervisor_heartbeat(tmp_path, monkeypatch):
    configure_shell(tmp_path)
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (object(), object()))
    healthy_pipeline(monkeypatch)
    write_supervisor_lock(tmp_path, heartbeat=datetime.now(timezone.utc) - timedelta(minutes=10))
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    body = client.get("/api/v1/status").json()
    assert body["ok"] is False
    assert body["merovingian"]["status"] == "unavailable"
    assert body["merovingian"]["supervisor"]["reason"] == "heartbeat_stale"


def test_bridge_fails_closed_when_canonical_command_database_is_unavailable(
    tmp_path, monkeypatch
):
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    response = client.post("/api/v1/ls-go/commands", json=command_payload())

    assert response.status_code == 503
    assert "canonical command database is unavailable" in response.json()["detail"]
    assert not (tmp_path / "Z Axis" / "Z+2_Neo" / "data" / "actions" / "ls_go_command_queue.jsonl").exists()


def test_bridge_command_replay_is_idempotent_and_conflict_safe(tmp_path, monkeypatch):
    database = CommandFixtureDatabase(tmp_path / "command.db")
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (database, object()))
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    first = client.post("/api/v1/ls-go/commands", json=command_payload())
    queue_path = Path(first.json()["artifact_ref"])
    first_bytes = queue_path.read_bytes()
    first_mtime_ns = queue_path.stat().st_mtime_ns

    replay = client.post(
        "/api/v1/ls-go/commands",
        json=command_payload(created_utc="2099-01-01T00:00:00Z"),
    )
    conflict = client.post(
        "/api/v1/ls-go/commands",
        json=command_payload(instruction="Different command content."),
    )

    assert first.status_code == 200
    assert replay.status_code == 200
    assert replay.json()["idempotent_replay"] is True
    assert replay.json()["canonical_payload_sha256"] == first.json()["canonical_payload_sha256"]
    assert queue_path.read_bytes() == first_bytes
    assert queue_path.stat().st_mtime_ns == first_mtime_ns
    assert conflict.status_code == 409
    assert queue_path.read_bytes() == first_bytes


def test_bridge_database_lookup_failure_is_503_and_never_appends_queue(
    tmp_path, monkeypatch
):
    class UnavailableDatabase:
        def get_connection(self):
            raise sqlite3.OperationalError("injected canonical database outage")

    monkeypatch.setattr(
        ls_go_bridge,
        "_try_get_services",
        lambda _root: (UnavailableDatabase(), object()),
    )
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    response = client.post("/api/v1/ls-go/commands", json=command_payload())

    queue_path = (
        tmp_path
        / "Z Axis"
        / "Z+2_Neo"
        / "data"
        / "actions"
        / "ls_go_command_queue.jsonl"
    )
    assert response.status_code == 503
    assert "canonical command database" in response.json()["detail"]
    assert not queue_path.exists()


def test_concurrent_identical_command_creates_one_queue_task_and_job(
    tmp_path, monkeypatch
):
    database = CommandFixtureDatabase(tmp_path / "concurrent.db")
    monkeypatch.setattr(
        ls_go_bridge,
        "_try_get_services",
        lambda _root: (database, object()),
    )
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    with ThreadPoolExecutor(max_workers=2) as executor:
        responses = list(
            executor.map(
                lambda _: client.post(
                    "/api/v1/ls-go/commands",
                    json=command_payload(),
                ),
                range(2),
            )
        )

    assert [response.status_code for response in responses] == [200, 200]
    assert sorted(response.json()["idempotent_replay"] for response in responses) == [
        False,
        True,
    ]
    queue_path = Path(responses[0].json()["artifact_ref"])
    assert len(queue_path.read_text(encoding="utf-8").splitlines()) == 1
    with database.get_connection() as connection:
        assert connection.execute("SELECT COUNT(*) FROM tasks").fetchone()[0] == 1
        assert connection.execute("SELECT COUNT(*) FROM jobs").fetchone()[0] == 1
        identity = connection.execute(
            "SELECT first_queue_offset, last_queue_offset, queue_occurrence_count "
            "FROM ls_go_command_identities WHERE command_id = ?",
            ("LSGO-TEST-001",),
        ).fetchone()
    assert identity[0] == 0
    assert identity[1] > identity[0]
    assert identity[2] == 1


def test_bridge_command_replay_does_not_duplicate_task_or_job(tmp_path, monkeypatch):
    database = CommandFixtureDatabase(tmp_path / "command.db")
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (database, object()))
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    first = client.post("/api/v1/ls-go/commands", json=command_payload())
    with database.get_connection() as connection:
        connection.execute("UPDATE tasks SET status = 'completed'")
    replay = client.post("/api/v1/ls-go/commands", json=command_payload())

    with database.get_connection() as connection:
        task_count = connection.execute("SELECT COUNT(*) FROM tasks").fetchone()[0]
        job_count = connection.execute("SELECT COUNT(*) FROM jobs").fetchone()[0]
    assert first.status_code == 200
    assert replay.status_code == 200
    assert replay.json()["idempotent_replay"] is True
    assert replay.json()["state"] == "completed"
    assert replay.json()["task_id"] == first.json()["task_id"]
    assert task_count == 1
    assert job_count == 1


def test_typed_v2_cognigrex_workflow_reaches_durable_job_params(
    tmp_path, monkeypatch
):
    database = CommandFixtureDatabase(tmp_path / "typed-command.db")
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (database, object()))
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    response = client.post(
        "/api/v1/ls-go/commands",
        json=command_payload(
            schema_version="lightspeed-go-command-v2",
            command_id="LSGO-V2-WORKFLOW-001",
            action_type="cognigrex_workflow",
            target_floor="Neo",
            execution_mode="queue",
            authorised_scope="all floors; private local queue",
            requested_scope="Neo private local queue",
        ),
    )

    assert response.status_code == 200, response.text
    with database.get_connection() as connection:
        params = json.loads(connection.execute("SELECT params_json FROM jobs").fetchone()[0])
    assert params["action_type"] == "cognigrex_workflow"
    assert params["execute"] is True
    assert params["allow_heavy"] is False


def test_typed_rfs_emff_sweep_is_hashed_and_persisted_without_heavy_authority(
    tmp_path, monkeypatch
):
    database = CommandFixtureDatabase(tmp_path / "typed-sweep.db")
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (database, object()))
    validated: list[dict] = []

    def validate(payload):
        validated.append(payload)
        return payload

    monkeypatch.setattr(
        ls_go_bridge,
        "_load_rfs_emff_sweep_module",
        lambda: types.SimpleNamespace(validate_sweep_request=validate),
    )
    client = TestClient(ls_go_bridge.create_app(tmp_path))
    action_payload = rfs_emff_action_payload()
    command = command_payload(
        schema_version="lightspeed-go-command-v2",
        command_id="LSGO-V2-RFS-EMFF-001",
        action_type="rfs_emff_sweep",
        action_payload=action_payload,
        target_floor="TheConstruct",
        execution_mode="queue",
        authorised_scope="all floors; private local queue",
        requested_scope="TheConstruct private local queue",
    )

    response = client.post("/api/v1/ls-go/commands", json=command)

    assert response.status_code == 200, response.text
    assert validated == [action_payload]
    queue_row = json.loads(Path(response.json()["artifact_ref"]).read_text(encoding="utf-8"))
    with database.get_connection() as connection:
        task_metadata = json.loads(
            connection.execute("SELECT metadata_json FROM tasks").fetchone()[0]
        )
        job_params = json.loads(connection.execute("SELECT params_json FROM jobs").fetchone()[0])
    assert queue_row["action_payload"] == action_payload
    assert task_metadata["action_payload"] == action_payload
    assert job_params["action_payload"] == action_payload
    assert job_params["allow_heavy"] is False
    assert job_params["execute"] is True
    assert response.json()["job"]["z_context"] == "TheConstruct"

    changed = json.loads(json.dumps(command))
    changed["action_payload"]["axes"][0]["values"] = [10.0, 30.0]
    conflict = client.post("/api/v1/ls-go/commands", json=changed)
    assert conflict.status_code == 409


@pytest.mark.parametrize(
    ("overrides", "detail"),
    [
        ({"target_floor": "Smith"}, "target TheConstruct"),
        ({"execution_mode": "review"}, "queue execution mode"),
        ({"allow_heavy": True}, "allow_heavy=false"),
    ],
)
def test_typed_rfs_emff_sweep_rejects_transport_scope_drift(
    tmp_path, monkeypatch, overrides, detail
):
    database = CommandFixtureDatabase(tmp_path / "typed-sweep.db")
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (database, object()))
    monkeypatch.setattr(
        ls_go_bridge,
        "_load_rfs_emff_sweep_module",
        lambda: types.SimpleNamespace(validate_sweep_request=lambda payload: payload),
    )
    client = TestClient(ls_go_bridge.create_app(tmp_path))
    command_overrides = {
        "schema_version": "lightspeed-go-command-v2",
        "command_id": "LSGO-V2-RFS-EMFF-INVALID",
        "action_type": "rfs_emff_sweep",
        "action_payload": rfs_emff_action_payload(),
        "target_floor": "TheConstruct",
        "execution_mode": "queue",
        "authorised_scope": "all floors; private local queue",
        "requested_scope": "TheConstruct private local queue",
    }
    command_overrides.update(overrides)
    command = command_payload(**command_overrides)

    response = client.post("/api/v1/ls-go/commands", json=command)

    assert response.status_code == 400
    assert detail in response.json()["detail"]
    assert not ls_go_bridge._queue_path(tmp_path).exists()


def test_typed_rfs_emff_sweep_fails_closed_without_executor_validator(
    tmp_path, monkeypatch
):
    database = CommandFixtureDatabase(tmp_path / "typed-sweep.db")
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (database, object()))
    monkeypatch.setattr(
        ls_go_bridge,
        "_load_rfs_emff_sweep_module",
        lambda: (_ for _ in ()).throw(ModuleNotFoundError("not installed")),
    )
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    response = client.post(
        "/api/v1/ls-go/commands",
        json=command_payload(
            schema_version="lightspeed-go-command-v2",
            command_id="LSGO-V2-RFS-EMFF-MISSING",
            action_type="rfs_emff_sweep",
            action_payload=rfs_emff_action_payload(),
            target_floor="TheConstruct",
            execution_mode="queue",
            authorised_scope="all floors; private local queue",
            requested_scope="TheConstruct private local queue",
        ),
    )

    assert response.status_code == 503
    assert "validator is unavailable" in response.json()["detail"]
    assert not ls_go_bridge._queue_path(tmp_path).exists()


def test_v2_command_requires_registered_action_type(tmp_path, monkeypatch):
    database = CommandFixtureDatabase(tmp_path / "typed-command.db")
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (database, object()))
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    response = client.post(
        "/api/v1/ls-go/commands",
        json=command_payload(schema_version="lightspeed-go-command-v2"),
    )

    assert response.status_code == 400
    assert "registered action_type" in response.json()["detail"]


def test_bridge_replay_repairs_one_incomplete_database_lifecycle(tmp_path, monkeypatch):
    database = CommandFixtureDatabase(tmp_path / "repair.db")
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (database, object()))
    original_create_job = ls_go_bridge._create_command_job
    attempts = 0

    def fail_once(*args, **kwargs):
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            raise OSError("injected job handoff failure")
        return original_create_job(*args, **kwargs)

    monkeypatch.setattr(ls_go_bridge, "_create_command_job", fail_once)
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    first = client.post("/api/v1/ls-go/commands", json=command_payload())
    queue_path = tmp_path / "Z Axis" / "Z+2_Neo" / "data" / "actions" / "ls_go_command_queue.jsonl"
    queue_bytes = queue_path.read_bytes()
    queue_mtime_ns = queue_path.stat().st_mtime_ns
    repaired = client.post("/api/v1/ls-go/commands", json=command_payload())
    replay = client.post("/api/v1/ls-go/commands", json=command_payload())

    with database.get_connection() as connection:
        task_count = connection.execute("SELECT COUNT(*) FROM tasks").fetchone()[0]
        job_count = connection.execute("SELECT COUNT(*) FROM jobs").fetchone()[0]
        connection.execute("DELETE FROM jobs")
        connection.execute("UPDATE tasks SET status = 'blocked'")
    terminal = client.post("/api/v1/ls-go/commands", json=command_payload())
    with database.get_connection() as connection:
        terminal_job_count = connection.execute("SELECT COUNT(*) FROM jobs").fetchone()[0]

    assert first.status_code == 503
    assert repaired.status_code == 200
    assert repaired.json()["idempotent_replay"] is True
    assert repaired.json()["repair_performed"] is True
    assert replay.json()["repair_performed"] is False
    assert task_count == 1
    assert job_count == 1
    assert terminal.json()["state"] == "blocked"
    assert terminal.json()["repair_performed"] is False
    assert terminal_job_count == 0
    assert queue_path.read_bytes() == queue_bytes
    assert queue_path.stat().st_mtime_ns == queue_mtime_ns


def test_bridge_rejects_command_without_achilles_oversight(tmp_path, monkeypatch):
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    response = client.post(
        "/api/v1/ls-go/commands",
        json=command_payload(oversight_floor="Neo"),
    )

    assert response.status_code == 400
    assert "Achilles oversight" in response.json()["detail"]


def test_bridge_rejects_command_without_canonical_authority_contract(
    tmp_path, monkeypatch
):
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    client = TestClient(ls_go_bridge.create_app(tmp_path))
    payload = command_payload()
    for field in ls_go_bridge.AUTHORITY_REQUIRED_FIELDS:
        payload.pop(field, None)

    response = client.post("/api/v1/ls-go/commands", json=payload)

    queue_path = (
        tmp_path
        / "Z Axis"
        / "Z+2_Neo"
        / "data"
        / "actions"
        / "ls_go_command_queue.jsonl"
    )
    assert response.status_code == 400
    assert "Required command field" in response.json()["detail"]
    assert not queue_path.exists()


def test_bridge_rejects_command_on_hold_authority_contract(tmp_path, monkeypatch):
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    response = client.post(
        "/api/v1/ls-go/commands",
        json=command_payload(approval_or_hold_state="hold"),
    )

    assert response.status_code == 403
    assert "not approved" in response.json()["detail"]


def test_bridge_rejects_command_outside_authorised_scope(tmp_path, monkeypatch):
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    response = client.post(
        "/api/v1/ls-go/commands",
        json=command_payload(
            authorised_scope="Oracle local review queue",
            requested_scope="Smith local review queue",
        ),
    )

    assert response.status_code == 403
    assert "outside authorised scope" in response.json()["detail"]


def test_bridge_rejects_command_inside_prohibited_scope(tmp_path, monkeypatch):
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    response = client.post(
        "/api/v1/ls-go/commands",
        json=command_payload(instruction="Publish the reviewed receipt."),
    )

    assert response.status_code == 403
    assert "prohibited scope" in response.json()["detail"]


def test_bridge_allows_bounded_command_that_names_negative_safeguards(tmp_path, monkeypatch):
    database = CommandFixtureDatabase(tmp_path / "bounded-command.db")
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (database, object()))
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    response = client.post(
        "/api/v1/ls-go/commands",
        json=command_payload(
            command_id="LSGO-TEST-NEGATIVE-SAFEGUARDS",
            instruction=(
                "Run a bounded local health evidence check and return a fixed receipt. "
                "Do not publish or mutate files."
            ),
            target_floor="Merovingian",
            authorised_scope="all floors; private local review queue; fixed receipts",
            prohibited_scope=(
                "public publish; destructive filesystem changes; workbook mutation; "
                "De Sporte launch; Mark III mesh export; heavy simulation without manual gate"
            ),
            requested_scope="Merovingian private local review queue",
        ),
    )

    assert response.status_code == 200, response.text
    assert response.json()["accepted"] is True


def test_bridge_allows_full_negated_live_safety_list(tmp_path, monkeypatch):
    database = CommandFixtureDatabase(tmp_path / "bounded-command-live-list.db")
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (database, object()))
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    response = client.post(
        "/api/v1/ls-go/commands",
        json=command_payload(
            command_id="LSGO-TEST-NEGATED-LIVE-SAFETY-LIST",
            instruction=(
                "Read local bridge health and return a fixed receipt. "
                "Do not publish, deploy, mutate Drive, change credentials, delete files, "
                "launch De Sporte, export Mark III meshes, or run heavy simulation."
            ),
            target_floor="Merovingian",
            authorised_scope="all floors; private local review queue; fixed receipts",
            prohibited_scope=(
                "public publish; destructive filesystem changes; workbook mutation; "
                "De Sporte launch; Mark III mesh export; heavy simulation without manual gate"
            ),
            requested_scope="Merovingian private local review queue",
        ),
    )

    assert response.status_code == 200, response.text
    assert response.json()["accepted"] is True


def test_bridge_keeps_positive_action_after_negated_safeguard_visible(tmp_path, monkeypatch):
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    response = client.post(
        "/api/v1/ls-go/commands",
        json=command_payload(
            instruction="Do not publish the draft, but deploy the reviewed release.",
        ),
    )

    assert response.status_code == 403
    assert "prohibited scope" in response.json()["detail"]


def test_bridge_does_not_treat_without_as_blanket_negation(tmp_path, monkeypatch):
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    response = client.post(
        "/api/v1/ls-go/commands",
        json=command_payload(
            instruction="Proceed without delay and deploy the reviewed release.",
        ),
    )

    assert response.status_code == 403
    assert "prohibited scope" in response.json()["detail"]


def test_bridge_stages_project_artifact_and_accepts_owner_review(tmp_path, monkeypatch):
    project_root = configure_shell(tmp_path)
    monkeypatch.setenv("LIGHTSPEED_OWNER_APPROVAL_TOKEN", "owner-test-token")
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    healthy_pipeline(monkeypatch)
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    projects = client.get("/api/v1/projects")
    assert projects.status_code == 200
    project = projects.json()["projects"][0]
    assert project["name"] == "Project Alpha"
    assert project["authority"] == "canonical"

    queued = client.post(
        f"/api/v1/projects/{project['project_id']}/receipts",
        json={
            "summary": "Validated bounded project work.",
            "artifact_paths": ["receipt.json", ".env"],
        },
    )
    assert queued.status_code == 200
    body = queued.json()
    review_id = body["review"]["review_id"]
    manifest = body["artifact_manifest"]
    assert manifest["copied_count"] == 1
    assert manifest["skipped_count"] == 1
    assert manifest["copied"][0]["project_relative_path"] == "receipt.json"
    copied_path = Path(manifest["copied"][0]["destination_path"])
    assert copied_path.is_file()
    assert copied_path.read_text(encoding="utf-8") == (project_root / "receipt.json").read_text(encoding="utf-8")
    assert manifest["skipped"][0]["reason"] == "blocked_secret_or_credential_pattern"
    assert (project_root / ".env").is_file()

    reviews = client.get("/api/v1/reviews")
    assert reviews.status_code == 200
    assert reviews.json()["reviews"][0]["review_id"] == review_id

    decision = client.post(
        f"/api/v1/reviews/{review_id}/decision",
        headers={"X-LightSpeed-Owner-Confirmation": "owner-test-token"},
        json={"decision": "approve", "note": "Owner reviewed."},
    )
    assert decision.status_code == 200
    assert decision.json()["receipt"]["decision"] == "approve"
    assert decision.json()["receipt"]["actor"] == "Nathaniel"


def test_bridge_review_decision_replay_is_idempotent_and_conflict_safe(tmp_path, monkeypatch):
    configure_shell(tmp_path)
    monkeypatch.setenv("LIGHTSPEED_OWNER_APPROVAL_TOKEN", "owner-test-token")
    pipeline = ProjectPipeline(tmp_path)
    pipeline.review_queue_path.write_text(
        json.dumps({"review_id": "review-idempotency-1", "state": "pending_review"}) + "\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    client = TestClient(ls_go_bridge.create_app(tmp_path))
    endpoint = "/api/v1/reviews/review-idempotency-1/decision"

    unauthenticated = client.post(
        endpoint,
        json={"decision": "approve", "note": "Owner reviewed."},
    )
    headers = {"X-LightSpeed-Owner-Confirmation": "owner-test-token"}
    first = client.post(
        endpoint,
        headers=headers,
        json={"decision": "approve", "note": "Owner reviewed."},
    )
    decision_bytes = pipeline.review_decisions_path.read_bytes()
    decision_mtime_ns = pipeline.review_decisions_path.stat().st_mtime_ns
    replay = client.post(
        endpoint,
        headers=headers,
        json={"decision": "approve", "note": "  Owner   reviewed. "},
    )
    conflict = client.post(
        endpoint,
        headers=headers,
        json={"decision": "hold", "note": "Needs evidence."},
    )

    assert unauthenticated.status_code == 403
    assert first.status_code == 200
    assert replay.status_code == 200
    assert replay.json()["receipt"]["idempotent_replay"] is True
    assert (
        replay.json()["receipt"]["canonical_payload_sha256"]
        == first.json()["receipt"]["canonical_payload_sha256"]
    )
    assert pipeline.review_decisions_path.read_bytes() == decision_bytes
    assert pipeline.review_decisions_path.stat().st_mtime_ns == decision_mtime_ns
    assert conflict.status_code == 409
    assert pipeline.review_decisions_path.read_bytes() == decision_bytes


def test_bridge_rejects_unknown_project_and_skips_outside_path(tmp_path, monkeypatch):
    configure_shell(tmp_path)
    outside = tmp_path / "outside.txt"
    outside.write_text("outside", encoding="utf-8")
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    healthy_pipeline(monkeypatch)
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    unknown = client.post(
        "/api/v1/projects/not-known/receipts",
        json={"summary": "No project.", "artifact_paths": []},
    )
    assert unknown.status_code == 404

    project = client.get("/api/v1/projects").json()["projects"][0]
    response = client.post(
        f"/api/v1/projects/{project['project_id']}/receipts",
        json={"summary": "Outside path test.", "artifact_paths": [str(outside)]},
    )
    assert response.status_code == 200
    manifest = response.json()["artifact_manifest"]
    assert manifest["copied_count"] == 0
    assert manifest["skipped"][0]["reason"] == "outside_registered_project_root"
    assert outside.read_text(encoding="utf-8") == "outside"


def test_bridge_lists_and_opens_bounded_project_files_read_only(tmp_path, monkeypatch):
    project_root = configure_shell(tmp_path)
    nested = project_root / "results" / "sweep.json"
    nested.parent.mkdir()
    nested.write_text('{"result":"derived"}\n', encoding="utf-8")
    binary = project_root / "model.glb"
    binary.write_bytes(b"glTF\x00bounded")
    source_before = {
        path.relative_to(project_root).as_posix(): (path.read_bytes(), path.stat().st_mtime_ns)
        for path in project_root.rglob("*")
        if path.is_file()
    }
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    monkeypatch.setenv(ls_go_bridge.OWNER_CONFIRMATION_ENV, "test-owner-token")
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    project = client.get("/api/v1/projects").json()["projects"][0]
    assert project["file_browser"] == {
        "state": "available",
        "reason": "Bounded read-only project metadata is available.",
    }
    listing = client.get(f"/api/v1/projects/{project['project_id']}/files?limit=20")

    assert listing.status_code == 200, listing.text
    body = listing.json()
    assert body["schema_version"] == "lightspeed-project-files-v1"
    assert body["state"] == "available"
    assert body["project"] == {
        "project_id": project["project_id"],
        "name": "Project Alpha",
        "authority": "canonical",
        "condition": "active",
    }
    relative_paths = {item["relative_path"] for item in body["files"]}
    assert relative_paths == {"README.md", "model.glb", "receipt.json", "results/sweep.json"}
    assert body["summary"]["blocked_file_count"] == 1
    assert ".env" not in json.dumps(body)
    assert str(project_root) not in json.dumps(body)

    unauthorized = client.get(
        f"/api/v1/projects/{project['project_id']}/files/results/sweep.json"
    )
    opened = client.get(
        f"/api/v1/projects/{project['project_id']}/files/results/sweep.json",
        headers={"X-LightSpeed-Owner-Confirmation": "test-owner-token"},
    )
    assert unauthorized.status_code == 403
    assert opened.status_code == 200, opened.text
    result = opened.json()
    assert result["schema_version"] == "lightspeed-project-file-open-result-v1"
    assert result["state"] == "opened_read_only"
    assert result["file"]["relative_path"] == "results/sweep.json"
    assert result["preview"] == {
        "state": "available",
        "encoding": "utf-8",
        "truncated": False,
        "text": nested.read_bytes().decode("utf-8"),
    }
    assert result["source_mutated"] is False
    assert str(project_root) not in json.dumps(result)

    binary_result = client.get(
        f"/api/v1/projects/{project['project_id']}/files/model.glb",
        headers={"X-LightSpeed-Owner-Confirmation": "test-owner-token"},
    )
    assert binary_result.status_code == 200
    assert binary_result.json()["preview"]["state"] == "metadata_only"
    assert binary_result.json()["preview"]["text"] is None

    source_after = {
        path.relative_to(project_root).as_posix(): (path.read_bytes(), path.stat().st_mtime_ns)
        for path in project_root.rglob("*")
        if path.is_file()
    }
    assert source_after == source_before


def test_bridge_project_file_access_fails_closed_on_unknown_blocked_and_traversal(
    tmp_path, monkeypatch
):
    configure_shell(tmp_path)
    outside = tmp_path / "outside.txt"
    outside.write_text("not-authorised", encoding="utf-8")
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    monkeypatch.setenv(ls_go_bridge.OWNER_CONFIRMATION_ENV, "test-owner-token")
    client = TestClient(ls_go_bridge.create_app(tmp_path))
    project = client.get("/api/v1/projects").json()["projects"][0]
    owner_headers = {"X-LightSpeed-Owner-Confirmation": "test-owner-token"}

    unknown_project = client.get("/api/v1/projects/not-known/files")
    blocked_file = client.get(
        f"/api/v1/projects/{project['project_id']}/files/.env",
        headers=owner_headers,
    )
    missing_file = client.get(
        f"/api/v1/projects/{project['project_id']}/files/missing.txt",
        headers=owner_headers,
    )

    assert unknown_project.status_code == 404
    assert blocked_file.status_code == 403
    assert missing_file.status_code == 404
    with pytest.raises(ls_go_bridge.ProjectFilePathRejected, match="Traversal"):
        ls_go_bridge.open_project_file(
            ProjectPipeline(tmp_path),
            project_id=project["project_id"],
            relative_path="../outside.txt",
        )
    with pytest.raises(ls_go_bridge.ProjectFilePathRejected, match="Absolute"):
        ls_go_bridge.open_project_file(
            ProjectPipeline(tmp_path),
            project_id=project["project_id"],
            relative_path=str(outside),
        )
    assert outside.read_text(encoding="utf-8") == "not-authorised"


def test_bridge_project_file_listing_reports_empty_and_preview_reports_empty(
    tmp_path, monkeypatch
):
    configure_shell(tmp_path)
    empty_project = (
        tmp_path / "Z Axis" / "Z+1_Architect" / "projects" / "Empty Project"
    )
    empty_project.mkdir()
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    monkeypatch.setenv(ls_go_bridge.OWNER_CONFIRMATION_ENV, "test-owner-token")
    client = TestClient(ls_go_bridge.create_app(tmp_path))
    projects = client.get("/api/v1/projects").json()["projects"]
    project = next(item for item in projects if item["name"] == "Empty Project")

    listing = client.get(f"/api/v1/projects/{project['project_id']}/files")
    zero_file = empty_project / "empty.txt"
    zero_file.touch()
    opened = client.get(
        f"/api/v1/projects/{project['project_id']}/files/empty.txt",
        headers={"X-LightSpeed-Owner-Confirmation": "test-owner-token"},
    )

    assert listing.status_code == 200
    assert listing.json()["state"] == "empty"
    assert listing.json()["files"] == []
    assert opened.status_code == 200
    assert opened.json()["preview"] == {
        "state": "empty",
        "encoding": "utf-8",
        "truncated": False,
        "text": "",
    }


def test_project_file_browser_rejects_a_symlinked_project_root(tmp_path, monkeypatch):
    project_root = configure_shell(tmp_path)
    pipeline = ProjectPipeline(tmp_path)
    project = pipeline.scan_projects()["projects"][0]
    original_is_symlink = Path.is_symlink
    monkeypatch.setattr(
        Path,
        "is_symlink",
        lambda path: True if path == project_root else original_is_symlink(path),
    )

    assert ls_go_bridge.project_file_access(pipeline, project) == {
        "state": "restricted",
        "reason": "Redirected project roots are retained as metadata-only references.",
    }

    with pytest.raises(ls_go_bridge.ProjectFileUnavailable, match="metadata-only references"):
        ls_go_bridge.list_project_files(
            pipeline,
            project_id=project["project_id"],
        )


def test_representation_edge_routes_are_disabled_by_default(tmp_path, monkeypatch):
    configure_shell(tmp_path)
    monkeypatch.delenv(FEATURE_FLAG, raising=False)
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    status = client.get("/api/v1/representation-edge/status")
    graphs = client.get("/api/v1/representation-graphs")

    assert status.status_code == 200
    assert status.json()["enabled"] is False
    assert graphs.status_code == 404
    assert not (tmp_path / "Z Axis" / "Z-4_Merovingian" / "data" / "db" / "lightspeed_unified.db").exists()


def test_representation_edge_api_renders_graphs_and_enforces_identity_first(tmp_path, monkeypatch):
    configure_shell(tmp_path)
    database = (
        tmp_path
        / "Z Axis"
        / "Z-4_Merovingian"
        / "data"
        / "db"
        / "lightspeed_unified.db"
    )
    database.parent.mkdir(parents=True)
    sqlite3.connect(database).close()
    monkeypatch.setenv(FEATURE_FLAG, "1")
    monkeypatch.setenv("LIGHTSPEED_OWNER_APPROVAL_TOKEN", "owner-test-token")
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    monkeypatch.setattr(
        ls_go_bridge,
        "build_representation_edge_store",
        lambda _root: RepresentationEdgeStore(database, enabled=True),
    )
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    graphs = client.get("/api/v1/representation-graphs")
    assert graphs.status_code == 200
    rows = graphs.json()["graphs"]
    assert {row["object"]["object_id"] for row in rows} == {
        "ASPHA.0001",
        "engineering-twin:rfs-emff-sandbox",
        "de-sporte-05d89c2a",
    }
    assert all("missing" in row and "conflicts" in row and "horizons" in row for row in rows)

    apophis = next(row for row in rows if row["object"]["object_id"] == "ASPHA.0001")
    review_id = apophis["review"]["review_id"]
    edge_id = apophis["edges"][0]["edge_id"]
    premature = client.post(
        f"/api/v1/representation-reviews/{review_id}/decision",
        headers={"X-LightSpeed-Owner-Confirmation": "owner-test-token"},
        json={
            "decision": "hold",
            "scope": "edges",
            "edge_ids": [edge_id],
        },
    )
    assert premature.status_code == 400

    identity = client.post(
        f"/api/v1/representation-reviews/{review_id}/decision",
        headers={"X-LightSpeed-Owner-Confirmation": "owner-test-token"},
        json={
            "decision": "provisional_approve",
            "scope": "identity",
            "note": "Candidate identity only.",
        },
    )
    assert identity.status_code == 200
    assert identity.json()["receipt"]["drive_write_executed"] is False

    edge = client.post(
        f"/api/v1/representation-reviews/{review_id}/decision",
        headers={"X-LightSpeed-Owner-Confirmation": "owner-test-token"},
        json={
            "decision": "request_evidence",
            "scope": "edges",
            "edge_ids": [edge_id],
            "note": "Stable workbook key required.",
        },
    )
    assert edge.status_code == 200

    promotions = client.get("/api/v1/representation-promotions").json()
    assert promotions["drive_write_executed"] is False
    assert promotions["readback_required"] is True


def test_representation_decision_rejects_actor_spoof_without_owner_confirmation(
    tmp_path, monkeypatch
):
    configure_shell(tmp_path)
    database = (
        tmp_path
        / "Z Axis"
        / "Z-4_Merovingian"
        / "data"
        / "db"
        / "lightspeed_unified.db"
    )
    database.parent.mkdir(parents=True)
    sqlite3.connect(database).close()
    monkeypatch.setenv(FEATURE_FLAG, "1")
    monkeypatch.setenv("LIGHTSPEED_OWNER_APPROVAL_TOKEN", "owner-test-token")
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    monkeypatch.setattr(
        ls_go_bridge,
        "build_representation_edge_store",
        lambda _root: RepresentationEdgeStore(database, enabled=True),
    )
    client = TestClient(ls_go_bridge.create_app(tmp_path))
    review_id = client.get("/api/v1/representation-graphs").json()["graphs"][0]["review"][
        "review_id"
    ]

    missing = client.post(
        f"/api/v1/representation-reviews/{review_id}/decision",
        json={
            "decision": "approve",
            "actor": "Nathaniel",
            "scope": "identity",
        },
    )
    wrong = client.post(
        f"/api/v1/representation-reviews/{review_id}/decision",
        headers={"X-LightSpeed-Owner-Confirmation": "wrong-token"},
        json={
            "decision": "approve",
            "actor": "Nathaniel",
            "scope": "identity",
        },
    )
    authenticated = client.post(
        f"/api/v1/representation-reviews/{review_id}/decision",
        headers={"X-LightSpeed-Owner-Confirmation": "owner-test-token"},
        json={
            "decision": "approve",
            "actor": "Achilles",
            "scope": "identity",
        },
    )
    monkeypatch.delenv("LIGHTSPEED_OWNER_APPROVAL_TOKEN")
    unconfigured = client.post(
        f"/api/v1/representation-reviews/{review_id}/decision",
        headers={"X-LightSpeed-Owner-Confirmation": "owner-test-token"},
        json={
            "decision": "request_evidence",
            "scope": "identity",
        },
    )

    assert missing.status_code == 403
    assert wrong.status_code == 403
    assert authenticated.status_code == 200
    assert authenticated.json()["receipt"]["actor"] == "Nathaniel"
    assert authenticated.json()["receipt"]["owner_authentication_verified"] is True
    assert unconfigured.status_code == 403


def test_corpus_cascade_plan_route_is_read_only_and_dependency_gated(tmp_path, monkeypatch):
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    client = TestClient(ls_go_bridge.create_app(tmp_path))
    body = {
        "corpus_snapshot": {
            "snapshot_id": "CGX-TEST-001",
            "source_refs": ["drive:test"],
            "values": {
                "input.a": {
                    "value": 2.0,
                    "units": "m",
                    "source_ref": "drive:test:a",
                    "evidence_state": "verified",
                }
            },
        },
        "tests": [
            {
                "test_id": "T-01",
                "capability_id": "python-deterministic",
                "kind": "formal_solver",
                "depends_on": [],
                "complexity_rank": 1,
                "input_bindings": {
                    "a": {"source": "corpus", "source_key": "input.a"}
                },
            },
            {
                "test_id": "T-02",
                "capability_id": "python-deterministic",
                "kind": "formal_solver",
                "depends_on": ["T-01"],
                "complexity_rank": 2,
                "input_bindings": {
                    "prior": {
                        "source": "dependency",
                        "test_id": "T-01",
                        "output_key": "result",
                    }
                },
            },
        ],
        "receipts": {},
    }

    response = client.post("/api/v1/test-cascade/plan", json=body)

    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["execution_performed"] is False
    assert payload["external_action_performed"] is False
    assert payload["canonical_mutation"] is False
    assert [item["semantic_state"] for item in payload["projection"]["tests"]] == [
        "ready",
        "blocked",
    ]
    assert payload["projection"]["tests"][0]["packet"]["result_values"] == {}



def test_conversion_plan_route_preserves_source_authority(tmp_path, monkeypatch):
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    contracts = tmp_path / "cgx" / "domain_templates"
    contracts.mkdir(parents=True)
    (contracts / "file_type_conversion_registry.json").write_text(
        json.dumps(
            {
                "schema": "CGX-FILE-TYPE-CONVERSION-REGISTRY/0.1",
                "types": [
                    {
                        "id": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                        "extensions": ["xlsx"],
                        "r1": "OOXML workbook/sheet/cell/table structure",
                        "adapter": "xlsx-ooxml-stdlib-v0.1",
                    }
                ],
                "fallback": {"status": "R0-reference-only"},
            }
        ),
        encoding="utf-8",
    )
    (contracts / "file_conversion_contract.json").write_text(
        json.dumps({"schema": "CGX-FILE-CONVERSION-CONTRACT/0.1"}),
        encoding="utf-8",
    )
    (contracts / "first_file_conversion_registry.json").write_text(
        json.dumps(
            {
                "schema": "CGX-FIRST-FILE-CONVERSION-REGISTRY/0.1",
                "mappings": [
                    {
                        "mapping_id": "FF-MARK3-XLSX-001",
                        "domain": "romer",
                        "source_sha256": "a" * 64,
                        "semantic_target": "/romer/mark-iii",
                        "evidence_ceiling": "source-bounded",
                    }
                ],
            }
        ),
        encoding="utf-8",
    )
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    response = client.post(
        "/api/v1/conversion/plan",
        json={
            "file_name": "Mark_III_Digital_Twin_v0_1.xlsx",
            "source_sha256": "a" * 64,
            "source_ref": "gdrive:mark3",
            "domain": "romer",
            "requested_outputs": ["mark3.graph"],
        },
    )

    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["execution_performed"] is False
    assert payload["external_action_performed"] is False
    assert payload["canonical_mutation"] is False
    assert payload["authority_transfer"] is False
    assert payload["plan"]["registered_mapping"]["mapping_id"] == "FF-MARK3-XLSX-001"
    assert payload["plan"]["source"]["native_authority_preserved"] is True
    assert [stage["class"] for stage in payload["plan"]["stages"]] == [
        "R0_EXACT",
        "R1_SEMANTIC_REVERSIBLE",
        "R2_RECONSTRUCTED",
        "R3_GENERATIVE",
    ]


def test_node_exchange_status_distinguishes_carrier_from_peer_compute(tmp_path, monkeypatch):
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    monkeypatch.setenv("LIGHTSPEED_NODE_ID", "bouwerbase")
    monkeypatch.setenv("LIGHTSPEED_VERIFIED_CARRIERS", "E-volume")
    monkeypatch.delenv("LIGHTSPEED_PEER_NODES", raising=False)
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    response = client.get("/api/v1/status")

    assert response.status_code == 200
    exchange = response.json()["node_exchange"]
    assert exchange["node_id"] == "bouwerbase"
    assert exchange["transport"]["verified_carriers"] == ["E-volume"]
    assert exchange["transport"]["peer_transport_verified"] is False
    assert exchange["compute"]["peer_compute_verified"] is False
    assert exchange["authority_transfer"] is False


def test_node_transfer_plan_requires_owner_and_does_not_move_bytes(tmp_path, monkeypatch):
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    monkeypatch.setenv("LIGHTSPEED_OWNER_APPROVAL_TOKEN", "owner-test-token")
    client = TestClient(ls_go_bridge.create_app(tmp_path))
    body = {
        "source_ref": "cgx://source/object-a",
        "source_sha256": "a" * 64,
        "size_bytes": 1024,
        "file_name": "object-a.bin",
        "source_node_id": "bouwerbase",
        "target_node_id": "field-node-1",
        "source_root_id": "local-source",
        "target_root_id": "node-staging",
        "object_id": "cgx:object:a",
    }

    denied = client.post("/api/v1/node-exchange/transfer/plan", json=body)
    response = client.post(
        "/api/v1/node-exchange/transfer/plan",
        json=body,
        headers={"X-LightSpeed-Owner-Confirmation": "owner-test-token"},
    )

    assert denied.status_code == 403
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["execution_performed"] is False
    assert payload["authority_transfer"] is False
    assert payload["canonical_mutation"] is False
    assert payload["required_execution_lease_class"] == "DIGITAL_WRITE"
    assert payload["plan"]["source_sha256"] == "a" * 64
    assert payload["plan"]["target_relative_path"].startswith("transfers/")


def test_node_compute_plan_is_owner_gated_and_execution_free(tmp_path, monkeypatch):
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    monkeypatch.setenv("LIGHTSPEED_OWNER_APPROVAL_TOKEN", "owner-test-token")
    client = TestClient(ls_go_bridge.create_app(tmp_path))
    body = {
        "instruction": "Reconcile the transferred bounded test payload.",
        "task_id": "CGX-T2",
        "run_id": "RUN-T2",
        "project_id": "LS-GO",
        "target_node_id": "bouwerbase",
        "capability_id": "cognigrex-supervised-workflow",
        "lease_ref": "LEASE-T2",
        "input_receipts": [
            {
                "transfer_id": "NXFER-T2",
                "state": "verified",
                "source_sha256": "b" * 64,
                "received_sha256": "b" * 64,
                "size_bytes": 64,
                "exact_readback": True,
            }
        ],
        "resource_budget": {"max_wall_seconds": 30, "allow_heavy": False},
    }

    response = client.post(
        "/api/v1/node-exchange/compute/plan",
        json=body,
        headers={"X-LightSpeed-Owner-Confirmation": "owner-test-token"},
    )

    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["execution_performed"] is False
    assert payload["authority_transfer"] is False
    assert payload["canonical_mutation"] is False
    assert payload["required_execution_lease_class"] == "COMPUTE_ONLY"
    assert payload["request"]["target_node_id"] == "bouwerbase"
    assert payload["request"]["resource_budget"]["allow_heavy"] is False

def test_node_exchange_status_reads_host_root_registry_without_activating_peer_compute(tmp_path, monkeypatch):
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda _root: (None, None))
    root = tmp_path / "node-root"
    root.mkdir()
    registry = tmp_path / "node-roots.json"
    registry.write_text(
        json.dumps({
            "schema_version": "cgx-node-root-registry-v1",
            "node_id": "bouwerbase",
            "roots": [{
                "root_id": "node-staging",
                "path": str(root),
                "access": "read_write",
                "kind": "staging",
            }],
        }),
        encoding="utf-8",
    )
    monkeypatch.setenv("LIGHTSPEED_NODE_ID", "bouwerbase")
    monkeypatch.setenv("LIGHTSPEED_NODE_ROOT_REGISTRY", str(registry))
    monkeypatch.setenv("LIGHTSPEED_PEER_NODES", " BOUWERBASE, second-device, second-device ")
    client = TestClient(ls_go_bridge.create_app(tmp_path))

    exchange = client.get("/api/v1/status").json()["node_exchange"]

    assert exchange["activation"]["host_root_registry_ready"] is True
    assert exchange["configured_peer_nodes"] == ["second-device"]
    assert exchange["transport"]["peer_transport_verified"] is False
    assert exchange["compute"]["peer_nodes"] == []
    assert exchange["activation"]["typed_transfer_queue_ready"] is True
    read_only = json.loads(registry.read_text(encoding="utf-8"))
    read_only["roots"][0]["access"] = "read"
    registry.write_text(json.dumps(read_only), encoding="utf-8")
    read_status = client.get("/api/v1/status").json()["node_exchange"]
    assert read_status["activation"]["host_root_registry_ready"] is True
    assert read_status["activation"]["typed_transfer_queue_ready"] is False
    assert exchange["activation"]["peer_compute_queue_ready"] is False
    assert exchange["compute"]["peer_compute_verified"] is False

@pytest.mark.parametrize("declared", [False, True])
def test_source_intake_payload_is_bound_to_existing_command_identity(tmp_path, monkeypatch, declared):
    database = CommandFixtureDatabase(tmp_path / 'intake.db')
    monkeypatch.setattr(ls_go_bridge, '_try_get_services', lambda _root: (database, object()))
    client = TestClient(ls_go_bridge.create_app(tmp_path))
    payload = {'source_path': str(tmp_path / 'source.md'), 'source_sha256': 'a' * 64}
    if declared:
        payload['source_path'] = str(tmp_path / 'source.dat')
        payload['declared_source_name'] = 'source.md'
    command = command_payload(schema_version='lightspeed-go-command-v2', command_id='LSGO-INTAKE-TEST',
                              action_type='source_preserving_intake', action_payload=payload,
                              target_floor='Neo', execution_mode='queue',
                              authorised_scope='all floors; private local queue', requested_scope='Neo private local queue')
    response = client.post('/api/v1/ls-go/commands', json=command)
    assert response.status_code == 200, response.text
    with database.get_connection() as connection:
        params = json.loads(connection.execute('SELECT params_json FROM jobs').fetchone()[0])
    assert params['action_payload'] == payload
    assert params['execute'] is True and params['allow_heavy'] is False
    if declared:
        command['action_payload']['declared_source_name'] = 'changed.csv'
    else:
        command['action_payload']['source_sha256'] = 'b' * 64
    assert client.post('/api/v1/ls-go/commands', json=command).status_code == 409
    command['command_id'] = 'LSGO-INTAKE-INVALID'
    command['action_payload']['output_path'] = str(tmp_path / 'escape')
    assert client.post('/api/v1/ls-go/commands', json=command).status_code == 400


def test_frontier_intake_identity_is_bounded_in_existing_command_and_job(tmp_path, monkeypatch):
    database = CommandFixtureDatabase(tmp_path / 'frontier-intake.db')
    database.execute_query = lambda _query, _params=(): []
    database.execute_update = lambda _query, _params=(): 0
    monkeypatch.setattr(ls_go_bridge, '_try_get_services', lambda _root: (database, object()))
    sessions = ls_go_bridge.OwnerSessionStore()
    owner_token, _ = sessions.issue(username='NCNB', credential_key_id='TEST-CREDENTIAL')
    change_token, _ = sessions.issue(username='NCNB', credential_key_id='TEST-CREDENTIAL',
                                     scope='password_change')
    monkeypatch.setattr(ls_go_bridge, 'OwnerSessionStore', lambda: sessions)
    monkeypatch.setattr(ls_go_bridge.CredentialStore, 'read_record',
                        lambda _self, _username: {'credential_key_id': 'TEST-CREDENTIAL'})
    monkeypatch.setattr(ls_go_bridge, 'credential_status', lambda _record: {
        'configured': True, 'credential_key_id': 'TEST-CREDENTIAL', 'must_change': False,
    })
    client = TestClient(ls_go_bridge.create_app(tmp_path))
    headers = {'X-LightSpeed-Session': owner_token}
    source = {'source_path': str(tmp_path / 'source.md'), 'source_sha256': 'a' * 64}
    frontier = {
        'domain': 'COGNIGREX', 'object_id': 'cgx://source/example', 'owner': 'COGNIGREX',
        'source_sha256': source['source_sha256'], 'operation': 'source_preserving_intake',
        'acceptance_version': 'v1', 'evidence_class': 'UNVERIFIED',
        'source_changed': True, 'dependencies_changed': False,
        'limits': {'max_elapsed_s': 60, 'max_tokens': 1, 'max_tool_calls': 1,
                   'max_retries': 0, 'max_cost_usd': 0.25},
        'usage': {'elapsed_s': 0, 'tokens': 0, 'tool_calls': 0,
                  'retries': 0, 'cost_usd': 0},
    }
    command = command_payload(schema_version='lightspeed-go-command-v2',
                              command_id='LSGO-FRONTIER-INTAKE-TEST',
                              action_type='source_preserving_intake', action_payload=source,
                              frontier_request=frontier, target_floor='Neo', execution_mode='queue',
                              authorised_scope='all floors; private local queue',
                              requested_scope='Neo private local queue')
    assert client.post('/api/v1/ls-go/commands', json=command).status_code == 401
    assert client.post('/api/v1/ls-go/commands', json=command,
                       headers={'X-LightSpeed-Session': 'invalid'}).status_code == 403
    assert client.post('/api/v1/ls-go/commands', json=command,
                       headers={'X-LightSpeed-Session': change_token}).status_code == 403
    response = client.post('/api/v1/ls-go/commands', json=command, headers=headers)
    assert response.status_code == 200, response.text
    with database.get_connection() as connection:
        task = json.loads(connection.execute('SELECT metadata_json FROM tasks').fetchone()[0])
        job = json.loads(connection.execute('SELECT params_json FROM jobs').fetchone()[0])
    assert task['frontier_request'] == frontier
    assert job['frontier_request'] == frontier
    assert task['frontier_authenticated_actor'] == 'NCNB'
    assert job['frontier_authenticated_actor'] == 'NCNB'
    assert job['action_payload'] == source
    command['frontier_request']['acceptance_version'] = 'v2'
    assert client.post('/api/v1/ls-go/commands', json=command, headers=headers).status_code == 409
    command['command_id'] = 'LSGO-FRONTIER-MISMATCH'
    command['frontier_request']['source_sha256'] = 'b' * 64
    assert client.post('/api/v1/ls-go/commands', json=command, headers=headers).status_code == 400
    command['frontier_request']['source_sha256'] = 'a' * 64
    command['frontier_request']['usage']['tool_calls'] = 1
    assert client.post('/api/v1/ls-go/commands', json=command, headers=headers).status_code == 400



def test_project_file_revision_and_revoked_owner(tmp_path, monkeypatch):
    import hashlib
    project_root=configure_shell(tmp_path)
    nested=project_root/"README.md"
    monkeypatch.setattr(ls_go_bridge,"_try_get_services",lambda _root:(None,None))
    monkeypatch.setenv(ls_go_bridge.OWNER_CONFIRMATION_ENV,"fixture-owner-token")
    client=TestClient(ls_go_bridge.create_app(tmp_path))
    pid=client.get("/api/v1/projects").json()["projects"][0]["project_id"]
    base=f"/api/v1/projects/{pid}/files"
    url=base+"/README.md"
    headers={"X-LightSpeed-Owner-Confirmation":"fixture-owner-token"}
    def revision():
        return next(x["metadata_revision"] for x in client.get(base).json()["files"] if x["relative_path"]=="README.md")
    stamp=revision()
    assert client.get(url,params={"expected_metadata_revision":stamp}).status_code==403
    good=client.get(url,params={"expected_metadata_revision":stamp},headers=headers)
    assert good.status_code==200 and good.headers["cache-control"]=="no-store"
    assert good.json()["preview_sha256"]==hashlib.sha256(nested.read_bytes()).hexdigest()
    assert good.json()["file"]["metadata_revision"]==stamp
    nested.write_bytes(nested.read_bytes()+b"\nfixture change")
    stale=client.get(url,params={"expected_metadata_revision":stamp},headers=headers)
    assert stale.status_code==409 and "preview" not in stale.json()
    assert client.get(url,params={"expected_metadata_revision":"bad"},headers=headers).status_code==400
    fresh=revision()
    original=ls_go_bridge.open_project_file
    def revoke(*a,**kw):
        result=original(*a,**kw)
        monkeypatch.delenv(ls_go_bridge.OWNER_CONFIRMATION_ENV,raising=False)
        return result
    monkeypatch.setattr(ls_go_bridge,"open_project_file",revoke)
    denied=client.get(url,params={"expected_metadata_revision":fresh},headers=headers)
    assert denied.status_code==403 and "preview" not in denied.json()



def test_source_review_owner_session_revision_and_revocation(tmp_path,monkeypatch):
    database=CommandFixtureDatabase(tmp_path/"review.db")
    database.execute_query=lambda *a:[]
    database.execute_update=lambda *a:0
    monkeypatch.setattr(ls_go_bridge,"_try_get_services",lambda _root:(database,object()))
    sessions=ls_go_bridge.OwnerSessionStore()
    token,_=sessions.issue(username="NCNB",credential_key_id="TEST-CREDENTIAL")
    change,_=sessions.issue(username="NCNB",credential_key_id="TEST-CREDENTIAL",scope="password_change")
    monkeypatch.setattr(ls_go_bridge,"OwnerSessionStore",lambda:sessions)
    monkeypatch.setattr(ls_go_bridge.CredentialStore,"read_record",lambda *_:{"credential_key_id":"TEST-CREDENTIAL"})
    monkeypatch.setattr(ls_go_bridge,"credential_status",lambda _:{"configured":True,"credential_key_id":"TEST-CREDENTIAL","must_change":False})
    monkeypatch.setenv(ls_go_bridge.OWNER_CONFIRMATION_ENV,"fixture-confirmation")
    client=TestClient(ls_go_bridge.create_app(tmp_path))
    base="/api/v1/object-context/"
    headers={"X-LightSpeed-Session":token}
    for mode in ("twin","atlas"):
        params={"review_mode":mode+"-index"}
        assert client.get(base+"index",params=params).status_code==403
        assert client.get(base+"index",params=params,headers={"X-LightSpeed-Owner-Confirmation":"fixture-confirmation"}).status_code==403
        assert client.get(base+"index",params=params,headers={"X-LightSpeed-Session":change}).status_code==403
        res=client.get(base+"index",params=params,headers=headers)
        assert res.status_code==200 and res.headers["cache-control"]=="no-store"
        idx=res.json()["index"];assert res.json()["task_lease_verified"] is False
        if mode=="twin":
            key="intersol";field="object_context"
            p={"expected_index_sha256":idx["review_sha256"],
               "expected_occurrence_sha256":idx["references"][key]["occurrence_sha256"]}
        else:
            key=sorted(idx["references"])[0];field="atlas_row"
            p={"expected_index_sha256":idx["workset_sha256"],"expected_source_sha256":idx["source_sha256"],
               "expected_occurrence_sha256":idx["references"][key]["row_sha256"]}
        p.update(review_mode=mode,task_id="fixture-review")
        out=client.get(base+key,params=p,headers=headers)
        assert out.status_code==200,out.text
        assert field in out.json() and not out.json()["task_lease_verified"] and not out.json()["native_admitted"]
        assert out.headers["cache-control"]=="no-store"
        assert out.json()["review_binding"]=={"mode":mode,"occurrence_id":key,"task_id":"fixture-review",
            "index_sha256":p["expected_index_sha256"],"occurrence_sha256":p["expected_occurrence_sha256"],
            "source_sha256":p.get("expected_source_sha256")}
        assert client.get(base+key,params=dict(p,expected_occurrence_sha256="0"*64),headers=headers).status_code==409
        assert client.get(base+key,params=dict(p,expected_index_sha256="0"*64),headers=headers).status_code==409
        assert client.get(base+key,params=dict(p,task_id=""),headers=headers).status_code==400
    original=ls_go_bridge.resolve_scoped_twin_context
    def revoke(*a,**kw):
        result=original(*a,**kw)
        sessions.revoke(token)
        return result
    idx=ls_go_bridge.twin_source_review_index()
    monkeypatch.setattr(ls_go_bridge,"resolve_scoped_twin_context",revoke)
    response=client.get(base+"intersol",params={"review_mode":"twin","task_id":"fixture-review",
         "expected_index_sha256":idx["review_sha256"],
         "expected_occurrence_sha256":idx["references"]["intersol"]["occurrence_sha256"]},headers=headers)
    assert response.status_code==403 and "object_context" not in response.json()


def test_pinned_atlas_carrier_owner_session(tmp_path,monkeypatch):
    import hashlib,json,zipfile
    from lightspeed_runtime.cgx_object_context import REPO_ROOT
    from lightspeed_runtime.cgx_cross_analysis import write_atlas_review_collection
    database=CommandFixtureDatabase(tmp_path/"review.db")
    database.execute_query=lambda *a:[]
    database.execute_update=lambda *a:0
    monkeypatch.setattr(ls_go_bridge,"_try_get_services",lambda _root:(database,object()))
    sessions=ls_go_bridge.OwnerSessionStore()
    token,_=sessions.issue(username="NCNB",credential_key_id="TEST-CREDENTIAL")
    monkeypatch.setattr(ls_go_bridge,"OwnerSessionStore",lambda:sessions)
    monkeypatch.setattr(ls_go_bridge.CredentialStore,"read_record",lambda *_:{"credential_key_id":"TEST-CREDENTIAL"})
    monkeypatch.setattr(ls_go_bridge,"credential_status",lambda _:{"configured":True,"credential_key_id":"TEST-CREDENTIAL","must_change":False})
    raw=(REPO_ROOT/"cgx/component_atlas/component_geometry_atlas_v0_1.json").read_bytes()
    stamp=hashlib.sha256(raw).hexdigest()
    idx=ls_go_bridge.atlas_review_workset(raw,expected_sha256=stamp)
    archive=tmp_path/"carrier.zip"
    with zipfile.ZipFile(archive,"w") as z:
        d,h=write_atlas_review_collection(z,raw,expected_sha256=stamp,
            expected_workset_sha256=idx["workset_sha256"],task_id="atlas-closure")
    stem=tmp_path/("CGX_Atlas_Review_"+h[:12])
    archive.rename(stem.with_suffix(".zip"))
    desc=stem.with_suffix(".json")
    desc.write_bytes(json.dumps(d,sort_keys=True,separators=(",",":"),ensure_ascii=True).encode("ascii"))
    monkeypatch.setenv("LIGHTSPEED_ATLAS_REVIEW_ROOT",str(tmp_path))
    monkeypatch.setenv("LIGHTSPEED_ATLAS_REVIEW_DESCRIPTOR_SHA256",h)
    monkeypatch.setenv("LIGHTSPEED_ATLAS_REVIEW_WORKSET_SHA256",idx["workset_sha256"])
    monkeypatch.setattr(ls_go_bridge,"hydrate_atlas_review_rows",lambda *a,**kw:pytest.fail("whole atlas fallback used"))
    client=TestClient(ls_go_bridge.create_app(tmp_path))
    key=sorted(d["entries"])[0]
    url="/api/v1/object-context/"+key
    params=dict(review_mode="atlas", task_id="fixture-review",expected_source_sha256=stamp,
        expected_index_sha256=idx["workset_sha256"],expected_occurrence_sha256=d["entries"][key]["sha256"])
    headers={"X-LightSpeed-Session":token}
    assert client.get(url,params=params).status_code==403
    response=client.get(url,params=params,headers=headers)
    assert response.status_code==200,response.text
    receipt=response.json()["review_receipt"]
    assert receipt["descriptor_sha256"]==h and receipt["task_id"]=="fixture-review"
    assert receipt["logical_fetched_bytes"]<len(raw) and not receipt["native_admitted"]
    assert client.get(url,params=dict(params,expected_index_sha256="0"*64),headers=headers).status_code==409
    desc.write_bytes(b"{}")
    assert client.get(url,params=params,headers=headers).status_code==409
    sessions.revoke(token)
    assert client.get(url,params=params,headers=headers).status_code==403

@pytest.mark.parametrize("variant", ["valid", "digest", "wrong_task", "wrong_params", "running", "duplicate", "action", "no_job"])
def test_native_index_recovers_pre_authority_archival_link(tmp_path, variant):
    database=CommandFixtureDatabase(tmp_path/"archive.db")
    path=tmp_path/"queue.jsonl"
    e={k:v for k,v in command_payload(command_id="ARCHIVE-EARLY").items() if k in {
        "schema_version","command_id","source","title","instruction","target_floor","oversight_floor",
        "priority","execution_mode","proof_required","public_safe"}}
    e.update(accepted_utc="2026-07-19T00:00:00Z",state="queued")
    digest=ls_go_bridge._canonical_sha256({k:v for k,v in ls_go_bridge._command_contract(e).items() if k in e})
    if variant=="action":e["action_type"]="local_floor_wakeup"
    if variant=="digest":digest="a"*64
    raw=(json.dumps(e)+"\n").encode()
    path.write_bytes(raw)
    idx=ls_go_bridge._PersistentCommandEnvelopeIndex(database,path)
    st=path.stat()
    with database.get_connection() as c:
        status="running" if variant=="running" else "completed"
        c.execute("INSERT INTO tasks (id,status,description,metadata_json) VALUES (1,?,?,?)",
                  (status,"changed" if variant=="wrong_task" else e["instruction"],json.dumps({"command_id":e["command_id"]})))
        params={k:e[k] for k in ("command_id","instruction","execution_mode","oversight_floor")}
        if variant=="wrong_params":params["instruction"]="changed"
        if variant!="no_job":
            c.execute("INSERT INTO jobs (id,job_type,task_id,status,params_json) VALUES (1,'ls_go_command',1,?,?)",(status,json.dumps(params)))
        if variant=="duplicate":
            c.execute("INSERT INTO jobs (id,job_type,task_id,status,params_json) VALUES (2,'ls_go_command',1,?,?)",(status,json.dumps(params)))
        c.execute("INSERT INTO ls_go_command_identities (command_id,canonical_payload_sha256,queue_state,queue_occurrence_count,first_queue_offset,last_queue_offset,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)",
                  (e["command_id"],digest,"queued",1,0,len(raw),"old","old"))
        c.execute("INSERT INTO ls_go_command_queue_state (queue_key,queue_path,device,inode,indexed_offset,observed_size,observed_mtime_ns,complete,updated_at) VALUES (?,?,?,?,?,?,?,?,?)",
                  (idx.QUEUE_KEY,str(path.absolute()),st.st_dev,st.st_ino,len(raw),len(raw),st.st_mtime_ns,1,"old"))
    report=idx.synchronize()
    assert report.get("archival_links_repaired",0)==int(variant=="valid")
    assert idx.synchronize().get("archival_links_repaired",0)==0
    assert path.read_bytes()==raw
    with database.get_connection() as c:
        row=c.execute("SELECT canonical_payload_sha256,task_id,job_id FROM ls_go_command_identities").fetchone()
        assert tuple(row)==(digest,1,1) if variant=="valid" else tuple(row)==(digest,None,None)
        assert c.execute("SELECT COUNT(*) FROM jobs").fetchone()[0]==(0 if variant=="no_job" else 2 if variant=="duplicate" else 1)
        assert c.execute("SELECT status FROM tasks").fetchone()[0]==status
