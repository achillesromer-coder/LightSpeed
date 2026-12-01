from __future__ import annotations

import hmac
import hashlib
import importlib
import json
from lightspeed_runtime.source_intake_executor import validate_intake_payload
from lightspeed_runtime.source_intake import SourceIntakeError
import os
import re
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
import sys
import threading
from typing import Any, Optional
from urllib.parse import urlsplit

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
import uvicorn

from lightspeed_runtime.corpus_test_orchestrator import (
    CorpusTestPlanError, assess_frontier_unit, plan_cascade,
)
from lightspeed_runtime.cgx_conversion_planner import CGXConversionPlanError, compile_conversion_plan
from lightspeed_runtime.cgx_capability_registry import CapabilityRegistryError
from lightspeed_runtime.cgx_family_topology import build_cgx_family_topology
from lightspeed_runtime.cgx_surface_projection import (
    build_unispace_surface_manifest, plan_temporary_subagent_batch,
)
from lightspeed_runtime.cgx_native_checkpoint import (
    NativeCheckpointError, host_checkpoint_store, persist_checkpoint,
    read_checkpoint, revoke_checkpoint,
)
from lightspeed_runtime.cgx_object_context import (CGXObjectContextError, resolve_object_context,
    twin_source_review_index, resolve_scoped_twin_context)
from lightspeed_runtime.cgx_cross_analysis import (CGXCrossAnalysisError, atlas_review_workset,
    hydrate_atlas_review_rows, hydrate_review_collection)
from lightspeed_runtime.project_artifact_store import stage_project_artifacts
from lightspeed_runtime.node_exchange import (
    NodeExchangeError,
    build_compute_request,
    build_exchange_status,
    build_transfer_envelope_from_manifest,
    load_node_root_registry,
)
from lightspeed_runtime.owner_credentials import (
    CredentialAuthenticationFailed,
    CredentialError,
    CredentialStore,
    CredentialUnavailable,
    OwnerSessionStore,
    credential_status,
    write_achilles_credential_reference,
)
from lightspeed_runtime.project_file_browser import (
    ProjectFileBlocked,
    ProjectFileNotFound,
    ProjectFilePathRejected,
    ProjectFileRevisionChanged,
    ProjectFileUnavailable,
    list_project_files,
    open_project_file,
    project_file_access,
)
from lightspeed_runtime.project_pipeline import ProjectPipeline, ReviewDecisionConflict
from lightspeed_runtime.representation_edge import (
    RepresentationEdgeDisabled,
    RepresentationValidationError,
    build_store as build_representation_edge_store,
    default_review_paths as representation_review_paths,
)
from lightspeed_runtime.result_receipt_browser import (
    ResultReceiptIdRejected,
    ResultReceiptNotFound,
    ResultReceiptUnavailable,
    list_result_receipts,
    open_result_receipt,
)
from lightspeed_runtime.storage_paths import neo_actions_root

LEGACY_COMMAND_SCHEMA = "lightspeed-go-command-v1"
COMMAND_SCHEMA = "lightspeed-go-command-v2"
COMMAND_SCHEMAS = {LEGACY_COMMAND_SCHEMA, COMMAND_SCHEMA}
ALLOWED_FLOORS = {
    "Achilles",
    "Neo",
    "Architect",
    "TheConstruct",
    "Morpheus",
    "Oracle",
    "Smith",
    "Merovingian",
    "Trinity",
}
ALLOWED_PRIORITIES = {"critical", "high", "normal", "low"}
ALLOWED_MODES = {"review", "queue"}
ALLOWED_ACTIONS = {
    "source_preserving_intake",
    "cognigrex_workflow",
    "local_agent_cycle",
    "local_floor_wakeup",
    "rfs_emff_sweep",
    "review_only",
    "transport_diagnostic",
}
APPROVED_AUTHORITY_STATES = {
    "approve",
    "approved",
    "operator_approved",
    "operator_authorized",
    "operator_authorised",
}
AUTHORITY_REQUIRED_FIELDS = (
    "canonical_gate_id",
    "owner_decision_ref",
    "core_acceptance_ref",
    "approval_or_hold_state",
    "authorised_scope",
    "prohibited_scope",
)
DEFAULT_ALLOWED_ORIGINS = [
    "https://lightspeed-go.nathaniel-b.chatgpt.site",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:4173",
    "http://localhost:5173",
    "http://localhost:4173",
]
OWNER_CONFIRMATION_ENV = "LIGHTSPEED_OWNER_APPROVAL_TOKEN"
OWNER_USERNAME_ENV = "LIGHTSPEED_OWNER_USERNAME"
_COMMAND_SUBMISSION_LOCK = threading.Lock()
_TERMINAL_COMMAND_STATES = frozenset(
    {"complete", "completed", "blocked", "failed", "cancelled", "canceled"}
)
_QUEUE_TAIL_MAX_BYTES = 2 * 1024 * 1024
_QUEUE_TAIL_MAX_LINE_BYTES = 256 * 1024
_LEGACY_COMMAND_LOOKUP_LIMIT = 64
_COMMAND_ID_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$")
_ACTION_PAYLOAD_MAX_BYTES = 64 * 1024


def _load_conversion_contracts(shell_root: Path) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
    roots = [
        shell_root / "cgx" / "domain_templates",
        shell_root.parent / "cgx" / "domain_templates",
    ]
    selected = next((root for root in roots if root.is_dir()), None)
    if selected is None:
        raise FileNotFoundError("CGX domain_templates directory is unavailable")
    names = (
        "file_type_conversion_registry.json",
        "file_conversion_contract.json",
        "first_file_conversion_registry.json",
    )
    payloads = []
    for name in names:
        path = selected / name
        if not path.is_file():
            raise FileNotFoundError(f"CGX conversion contract is unavailable: {name}")
        payloads.append(json.loads(path.read_text(encoding="utf-8")))
    return payloads[0], payloads[1], payloads[2]


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _pid_alive(pid: int | None) -> bool:
    if not pid or pid <= 0:
        return False
    if pid == os.getpid():
        return True
    if os.name == "nt":
        import ctypes

        process_query_limited_information = 0x1000
        handle = ctypes.windll.kernel32.OpenProcess(
            process_query_limited_information, False, int(pid)
        )
        if not handle:
            return False
        ctypes.windll.kernel32.CloseHandle(handle)
        return True
    try:
        os.kill(pid, 0)
    except OSError:
        return False
    return True


def _supervisor_status(shell_root: Path) -> dict[str, Any]:
    lock_path = (
        shell_root
        / "Z Axis"
        / "Z-4_Merovingian"
        / "data"
        / "runtime_exports"
        / "merovingian_supervisor.lock.json"
    )
    try:
        payload = json.loads(lock_path.read_text(encoding="utf-8"))
        heartbeat = datetime.fromisoformat(str(payload["heartbeat_utc"]).replace("Z", "+00:00"))
        if heartbeat.tzinfo is None:
            heartbeat = heartbeat.replace(tzinfo=timezone.utc)
        age_seconds = max(0.0, (datetime.now(timezone.utc) - heartbeat).total_seconds())
        interval_seconds = max(30, min(int(payload.get("interval_seconds", 60)), 3600))
        stale_after_seconds = max(90, interval_seconds * 2 + 15)
        pid = int(payload.get("pid"))
    except (OSError, KeyError, TypeError, ValueError, json.JSONDecodeError) as exc:
        return {
            "alive": False,
            "reason": f"invalid_or_missing_supervisor_lock:{type(exc).__name__}",
            "lock_path": str(lock_path),
        }

    process_alive = _pid_alive(pid)
    heartbeat_fresh = age_seconds <= stale_after_seconds
    return {
        "alive": process_alive and heartbeat_fresh,
        "pid": pid,
        "process_alive": process_alive,
        "heartbeat_fresh": heartbeat_fresh,
        "heartbeat_utc": heartbeat.astimezone(timezone.utc).isoformat(timespec="seconds"),
        "heartbeat_age_seconds": round(age_seconds, 3),
        "stale_after_seconds": stale_after_seconds,
        "state": payload.get("state"),
        "lock_path": str(lock_path),
        "reason": (
            "live"
            if process_alive and heartbeat_fresh
            else "process_not_running" if not process_alive else "heartbeat_stale"
        ),
    }


def _bounded(value: Any, *, maximum: int, required: bool = False) -> str:
    text = " ".join(str(value or "").split()).strip()[:maximum]
    if required and not text:
        raise HTTPException(status_code=400, detail="Required command field is missing")
    return text


def _validated_browser_origin(value: str) -> str:
    candidate = value.strip()
    if not candidate or candidate == "*":
        raise ValueError("LightSpeed GO origins must be explicit absolute origins")
    try:
        parsed = urlsplit(candidate)
        port = parsed.port
    except ValueError as exc:
        raise ValueError("LightSpeed GO origins must be valid absolute origins") from exc
    if not parsed.scheme or not parsed.hostname:
        raise ValueError("LightSpeed GO origins must be valid absolute origins")
    if parsed.username or parsed.password:
        raise ValueError("LightSpeed GO origins must not contain credentials")
    if parsed.path not in {"", "/"} or parsed.query or parsed.fragment:
        raise ValueError("LightSpeed GO origins must not contain a path, query or fragment")

    host = parsed.hostname.lower()
    loopback = host in {"127.0.0.1", "localhost", "::1"}
    scheme = parsed.scheme.lower()
    if scheme != "https" and not (scheme == "http" and loopback):
        raise ValueError("Remote LightSpeed GO origins must use HTTPS")

    bracketed_host = f"[{host}]" if ":" in host else host
    authority = f"{bracketed_host}:{port}" if port is not None else bracketed_host
    return f"{scheme}://{authority}"


def _allowed_origins() -> list[str]:
    configured = _configured_remote_origins()
    origins: list[str] = []
    for item in [*DEFAULT_ALLOWED_ORIGINS, *configured]:
        origin = _validated_browser_origin(item)
        if origin not in origins:
            origins.append(origin)
    return origins


def _configured_remote_origins() -> list[str]:
    origins: list[str] = []
    configured = os.environ.get("LIGHTSPEED_GO_ALLOWED_ORIGINS", "").split(",")
    for item in configured:
        if not item.strip():
            continue
        origin = _validated_browser_origin(item)
        if origin not in origins:
            origins.append(origin)
    return origins


def _remote_access_status(
    credential: dict[str, Any], configured_origins: list[str]
) -> dict[str, Any]:
    owner_auth_configured = bool(credential.get("configured"))
    owner_password_change_required = bool(credential.get("must_change"))
    private_https_origin_count = sum(
        1 for origin in configured_origins if origin.startswith("https://")
    )
    if private_https_origin_count == 0:
        state = "local_only"
    elif not owner_auth_configured or owner_password_change_required:
        state = "credential_gate"
    else:
        state = "ready_for_private_relay_verification"
    return {
        "state": state,
        "private_https_origin_count": private_https_origin_count,
        "owner_auth_configured": owner_auth_configured,
        "owner_password_change_required": owner_password_change_required,
        "off_device_verified": False,
        "public_direct_execution": False,
        "boundary": (
            "Transport configuration is not off-device proof; verify the owner-selected "
            "TLS relay and authenticated review flow from the remote device."
        ),
    }


def _verified_owner_actor(
    confirmation: str | None,
    *,
    session_token: str | None = None,
    credential_store: CredentialStore | None = None,
    session_store: OwnerSessionStore | None = None,
) -> str:
    if session_token and credential_store is not None and session_store is not None:
        try:
            session = session_store.verify(session_token, required_scope="owner")
            record = credential_store.read_record(session.username)
            status = credential_status(record)
        except (CredentialError, CredentialUnavailable) as exc:
            raise HTTPException(status_code=403, detail=str(exc)) from exc
        if not status.get("configured"):
            raise HTTPException(status_code=403, detail="Owner credential is not configured")
        if status.get("credential_key_id") != session.credential_key_id:
            session_store.revoke(session_token)
            raise HTTPException(status_code=403, detail="Owner session was superseded by a password rotation")
        if status.get("must_change"):
            raise HTTPException(status_code=428, detail="Password change is required before owner actions")
        return session.username

    expected = os.environ.get(OWNER_CONFIRMATION_ENV, "")
    if not expected:
        raise HTTPException(
            status_code=403,
            detail=f"Owner confirmation is not configured in {OWNER_CONFIRMATION_ENV}",
        )
    if not confirmation or not hmac.compare_digest(confirmation, expected):
        raise HTTPException(status_code=403, detail="Owner confirmation failed")
    return "Nathaniel"


def _try_get_services(shell_root: Path):
    merovingian_root = shell_root / "Z Axis" / "Z-4_Merovingian"
    # A temporary or recovery shell must not fall through to an unrelated
    # ambient ``core`` package on sys.path and initialize that package's floors.
    if not (merovingian_root / "core").is_dir():
        return None, None
    if str(merovingian_root) not in sys.path:
        sys.path.insert(0, str(merovingian_root))
    try:
        services_module = importlib.import_module("core.services")
        module_file = getattr(services_module, "__file__", None)
        if not module_file:
            return None, None
        module_path = Path(module_file).resolve()
        embedded_root = merovingian_root.resolve()
        if not module_path.is_relative_to(embedded_root):
            return None, None
        initialize_services = getattr(services_module, "initialize_services")

        services = initialize_services()
        return services.get("database"), services.get("storage")
    except Exception:
        return None, None


def _queue_path(root: Path) -> Path:
    path = neo_actions_root(root) / "ls_go_command_queue.jsonl"
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def _read_queue(root: Path, limit: int = 30) -> list[dict[str, Any]]:
    path = _queue_path(root)
    if not path.is_file():
        return []
    bounded_limit = max(1, min(int(limit), 200))
    try:
        size = path.stat().st_size
        read_size = min(int(size), _QUEUE_TAIL_MAX_BYTES)
        with path.open("rb") as stream:
            stream.seek(max(0, int(size) - read_size))
            tail = stream.read(read_size)
    except OSError:
        return []
    if len(tail) != read_size:
        return []
    if int(size) > read_size:
        newline = tail.find(b"\n")
        tail = tail[newline + 1 :] if newline >= 0 else b""
    if tail and not tail.endswith(b"\n"):
        tail = tail[: tail.rfind(b"\n") + 1] if b"\n" in tail else b""
    rows: list[dict[str, Any]] = []
    for raw_line in reversed(tail.splitlines()):
        if not raw_line or len(raw_line) > _QUEUE_TAIL_MAX_LINE_BYTES:
            continue
        try:
            value = json.loads(raw_line.decode("utf-8", errors="strict"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            continue
        if isinstance(value, dict):
            rows.append(value)
            if len(rows) >= bounded_limit:
                break
    return rows


def _append_queue(root: Path, payload: dict[str, Any]) -> str:
    path = _queue_path(root)
    with path.open("a", encoding="utf-8") as stream:
        stream.write(json.dumps(payload, ensure_ascii=False, sort_keys=True) + "\n")
    return str(path)


def _canonical_queue_index_gate_authorized(shell_root: Path) -> bool:
    try:
        launch_control = json.loads(
            (shell_root / "config" / "launch_control.json").read_text(encoding="utf-8")
        )
    except (OSError, TypeError, ValueError, json.JSONDecodeError):
        return False
    gates = launch_control.get("manual_gates")
    return any(
        isinstance(item, dict)
        and item.get("gate_id") == "canonical_queue_indexes"
        and str(item.get("state") or "").casefold() == "operator_authorized"
        for item in (gates if isinstance(gates, list) else [])
    )


ACTIVE_PRIVATE_LAUNCH_STATES = {
    "private_soft_cognigrex_active",
    "sandbox_soft_launch_active",
    "gate_released_cognigrex_operations_active",
}


def _current_go_authority_contract(shell_root: Path) -> dict[str, str]:
    """Return the bounded command authority currently released by local canon."""
    try:
        approvals = json.loads(
            (shell_root / "config" / "operator_approval_manifest.json").read_text(
                encoding="utf-8"
            )
        )
        launch_control = json.loads(
            (shell_root / "config" / "launch_control.json").read_text(encoding="utf-8")
        )
    except (OSError, TypeError, ValueError, json.JSONDecodeError):
        return {
            "canonical_gate_id": "unavailable",
            "owner_decision_ref": "unavailable",
            "core_acceptance_ref": "unavailable",
            "approval_or_hold_state": "hold",
            "authorised_scope": "none",
            "prohibited_scope": "all execution",
        }

    release = approvals.get("gate_release") if isinstance(approvals, dict) else {}
    approval_flags = approvals.get("approvals") if isinstance(approvals, dict) else {}
    release = release if isinstance(release, dict) else {}
    approval_flags = approval_flags if isinstance(approval_flags, dict) else {}
    gate_id = str(release.get("release_id") or "").strip()
    owner_ref = str(release.get("source") or "").strip()
    control_id = str(launch_control.get("control_id") or "").strip()
    launch_gate = str(launch_control.get("gate") or "").strip()
    launch_state = str(launch_control.get("state") or "").casefold()
    approved = bool(
        approval_flags.get("ls_go_queue")
        and gate_id
        and owner_ref
        and control_id
        and launch_gate
        and launch_state in ACTIVE_PRIVATE_LAUNCH_STATES
    )
    return {
        "canonical_gate_id": gate_id or "unavailable",
        "owner_decision_ref": owner_ref or "unavailable",
        "core_acceptance_ref": f"{control_id}:{launch_gate}" if control_id and launch_gate else "unavailable",
        "approval_or_hold_state": "approved" if approved else "hold",
        "authorised_scope": (
            "all floors; private local review queue; internal bounded execution; fixed receipts"
            if approved
            else "none"
        ),
        "prohibited_scope": (
            "public publish; destructive filesystem changes; workbook mutation; "
            "De Sporte launch; Mark III mesh export; heavy simulation without manual gate"
        ),
    }


def _canonical_sha256(value: dict[str, Any]) -> str:
    payload = json.dumps(
        value,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _load_rfs_emff_sweep_module():
    """Load the executor-owned RFS/EMFF request schema lazily.

    The transport must not carry a second allowlist that can drift from the
    executor. Until the executor module and validator are installed, this
    action therefore fails closed before any queue or database write.
    """
    return importlib.import_module("lightspeed_runtime.rfs_emff_sweep")


def _canonical_json_clone(value: Any, *, maximum_bytes: int) -> Any:
    try:
        encoded = json.dumps(
            value,
            allow_nan=False,
            ensure_ascii=False,
            sort_keys=True,
            separators=(",", ":"),
        ).encode("utf-8")
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail="action_payload must be finite JSON") from exc
    if len(encoded) > maximum_bytes:
        raise HTTPException(
            status_code=400,
            detail=f"action_payload exceeds {maximum_bytes} canonical JSON bytes",
        )
    return json.loads(encoded.decode("utf-8"))


def _validated_rfs_emff_action_payload(value: Any) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise HTTPException(status_code=400, detail="rfs_emff_sweep requires an action_payload object")
    candidate = _canonical_json_clone(value, maximum_bytes=_ACTION_PAYLOAD_MAX_BYTES)
    try:
        module = _load_rfs_emff_sweep_module()
    except (ImportError, ModuleNotFoundError) as exc:
        raise HTTPException(
            status_code=503,
            detail="RFS/EMFF sweep schema validator is unavailable",
        ) from exc
    validator = getattr(module, "validate_sweep_request", None)
    if not callable(validator):
        raise HTTPException(
            status_code=503,
            detail="RFS/EMFF sweep schema validator is unavailable",
        )
    try:
        normalized = validator(candidate)
    except (TypeError, ValueError) as exc:
        detail = str(exc).strip() or "invalid RFS/EMFF sweep request"
        raise HTTPException(status_code=400, detail=detail[:500]) from exc
    if not isinstance(normalized, dict):
        raise HTTPException(
            status_code=503,
            detail="RFS/EMFF sweep schema validator returned an invalid contract",
        )
    return _canonical_json_clone(normalized, maximum_bytes=_ACTION_PAYLOAD_MAX_BYTES)


def _validated_intake_frontier_request(value: Any, *, source_sha256: str) -> dict[str, Any]:
    candidate = _canonical_json_clone(value, maximum_bytes=_ACTION_PAYLOAD_MAX_BYTES)
    try:
        decision = assess_frontier_unit(candidate)
    except CorpusTestPlanError as exc:
        raise HTTPException(status_code=400, detail=str(exc)[:500]) from exc
    if (candidate.get("operation") != "source_preserving_intake"
            or decision["source_sha256"] != source_sha256):
        raise HTTPException(status_code=400, detail="frontier request differs from intake source identity")
    usage = candidate["usage"]
    if (any(usage[field] != 0 for field in ("elapsed_s", "tokens", "tool_calls", "retries"))
            or usage.get("cost_usd", 0) != 0):
        raise HTTPException(status_code=400, detail="new frontier work requires zero initial usage")
    if decision["verdict"] != "READY_FOR_BOUNDED_WORK":
        raise HTTPException(status_code=400, detail="frontier unit is not ready for bounded work")
    return candidate


def _command_contract(payload: dict[str, Any]) -> dict[str, Any]:
    """Return the immutable LS GO command content, excluding transport timestamps."""
    contract = {
        "schema_version": str(payload.get("schema_version") or COMMAND_SCHEMA),
        "command_id": str(payload.get("command_id") or ""),
        "source": str(payload.get("source") or "LS GO"),
        "title": str(payload.get("title") or ""),
        "instruction": str(payload.get("instruction") or ""),
        "target_floor": str(payload.get("target_floor") or ""),
        "oversight_floor": str(payload.get("oversight_floor") or ""),
        "priority": str(payload.get("priority") or "normal"),
        "execution_mode": str(payload.get("execution_mode") or "review"),
        "action_type": str(payload.get("action_type") or ""),
        "proof_required": payload.get("proof_required") is True,
        "public_safe": payload.get("public_safe") is True,
        "canonical_gate_id": str(payload.get("canonical_gate_id") or ""),
        "owner_decision_ref": str(payload.get("owner_decision_ref") or ""),
        "core_acceptance_ref": str(payload.get("core_acceptance_ref") or ""),
        "approval_or_hold_state": str(payload.get("approval_or_hold_state") or ""),
        "authorised_scope": str(payload.get("authorised_scope") or ""),
        "prohibited_scope": str(payload.get("prohibited_scope") or ""),
        "requested_scope": str(payload.get("requested_scope") or ""),
    }
    if "action_payload" in payload:
        contract["action_payload"] = payload.get("action_payload")
    if "frontier_request" in payload:
        contract["frontier_request"] = payload.get("frontier_request")
        contract["frontier_authenticated_actor"] = payload.get("frontier_authenticated_actor")
    return contract


def _command_payload_sha256(payload: dict[str, Any]) -> str:
    return _canonical_sha256(_command_contract(payload))


class CommandDatabaseUnavailable(RuntimeError):
    """Raised when canonical command state cannot be read transactionally."""


class CommandIdentitySchemaUnavailable(CommandDatabaseUnavailable):
    """Raised until the explicit canonical-DB command migration is installed."""


class CommandIdentityConflict(ValueError):
    """Raised when a command ID already identifies different immutable content."""


class CommandQueueIndexStale(RuntimeError):
    """Raised when immutable queue replacement, truncation, or corruption is detected."""


class CommandQueueIndexPreparing(RuntimeError):
    """Raised after one bounded index chunk commits but before queue EOF is indexed."""


_COMMAND_IDENTITY_COLUMNS = {
    "command_id",
    "canonical_payload_sha256",
    "queue_state",
    "queue_occurrence_count",
    "first_queue_offset",
    "last_queue_offset",
    "task_id",
    "job_id",
    "created_at",
    "updated_at",
}
_COMMAND_QUEUE_STATE_COLUMNS = {
    "queue_key",
    "queue_path",
    "device",
    "inode",
    "indexed_offset",
    "observed_size",
    "observed_mtime_ns",
    "complete",
    "updated_at",
}


class _PersistentCommandEnvelopeIndex:
    """Bounded JSONL-to-canonical-DB command identity index.

    Construction performs no queue or database I/O. Each synchronization reads
    at most ``SCAN_BYTES`` and persists only command identity/hash/offset data;
    no command payload corpus is retained in RAM or duplicated into SQLite.
    """

    QUEUE_KEY = "canonical"
    SCAN_BYTES = 1024 * 1024

    def __init__(self, db: Any, path: Path):
        self.db = db
        self.path = Path(path)

    @staticmethod
    def _file_identity(stat_result: os.stat_result) -> tuple[int, int]:
        return int(stat_result.st_dev), int(stat_result.st_ino)

    @staticmethod
    def _table_columns(cursor: Any, table: str) -> set[str]:
        cursor.execute(f"PRAGMA table_info({table})")
        return {
            str(row.get("name") if isinstance(row, dict) else row[1])
            for row in cursor.fetchall()
        }

    def _require_schema(self, cursor: Any) -> None:
        identity_columns = self._table_columns(cursor, "ls_go_command_identities")
        state_columns = self._table_columns(cursor, "ls_go_command_queue_state")
        if not _COMMAND_IDENTITY_COLUMNS.issubset(identity_columns) or not (
            _COMMAND_QUEUE_STATE_COLUMNS.issubset(state_columns)
        ):
            raise CommandIdentitySchemaUnavailable(
                "LS GO command identity schema is unavailable; run the audited "
                "ensure_ls_go_command_identity_schema migration"
            )

    def _state(self, cursor: Any) -> dict[str, Any]:
        cursor.execute(
            "SELECT * FROM ls_go_command_queue_state WHERE queue_key = ?",
            (self.QUEUE_KEY,),
        )
        return _row_mapping(cursor, cursor.fetchone())

    @staticmethod
    def _pre_authority_archive_link(cursor: Any, envelope: dict[str, Any], record: dict[str, Any]) -> tuple[int, int] | None:
        """Resolve an existing pre-authority v1 identity to its unique terminal lifecycle.

        No fresh legacy digest is accepted. Only original, already-indexed
        content and exact existing terminal task/job metadata can qualify.
        Never creates work, changes an outcome, or grants execution authority.
        """
        fields = {"schema_version", "command_id", "source", "title", "instruction",
                  "target_floor", "oversight_floor", "priority", "execution_mode",
                  "proof_required", "public_safe", "accepted_utc", "state"}
        if (set(envelope) != fields or envelope.get("schema_version") != "lightspeed-go-command-v1"
                or envelope.get("proof_required") is not True or envelope.get("public_safe") is not True
                or record.get("command_id") != envelope.get("command_id")
                or record.get("job_id") is not None or record.get("task_id") is not None
                or record.get("queue_occurrence_count") != 1):
            return None
        contract = _command_contract(envelope)
        original = _canonical_sha256({k: v for k, v in contract.items() if k in envelope})
        if original != record.get("canonical_payload_sha256"):
            return None
        ident = envelope["command_id"]
        cursor.execute(
            "SELECT id,status,description,metadata_json FROM tasks "
            "WHERE json_extract(CASE WHEN json_valid(metadata_json) THEN metadata_json ELSE '{}' END, '$.command_id')=? LIMIT 2",
            (ident,),
        )
        tasks = [_row_mapping(cursor, row) for row in cursor.fetchmany(2)]
        if len(tasks) != 1:
            return None
        task = tasks[0]
        if (task.get("status") not in {"completed", "blocked", "held"}
                or task.get("description") != envelope["instruction"]):
            return None
        cursor.execute(
            "SELECT id,task_id,status,params_json FROM jobs WHERE job_type=? "
            "AND json_extract(CASE WHEN json_valid(params_json) THEN params_json ELSE '{}' END, '$.command_id')=? LIMIT 2",
            ("ls_go_command", ident),
        )
        jobs = [_row_mapping(cursor, row) for row in cursor.fetchmany(2)]
        if len(jobs) != 1:
            return None
        job = jobs[0]
        try:
            params = json.loads(job["params_json"])
        except (ValueError, TypeError, KeyError):
            return None
        if (job.get("task_id") != task.get("id") or job.get("status") != task["status"]
                or not isinstance(params, dict)
                or set(params) != {"command_id", "instruction", "execution_mode", "oversight_floor"}
                or any(params[k] != envelope[k] for k in params)):
            return None
        cursor.execute(
            "SELECT command_id FROM ls_go_command_identities WHERE (job_id=? OR task_id=?) AND command_id<>? LIMIT 1",
            (job["id"], task["id"], ident),
        )
        if cursor.fetchone() is not None:
            return None
        return int(task["id"]), int(job["id"])

    def _repair_indexed_archives(self, cursor: Any, identity: tuple[int, int], indexed_offset: int) -> int:
        """Bounded recovery of existing indexed offsets, in the native index transaction."""
        cursor.execute(
            "SELECT * FROM ls_go_command_identities WHERE task_id IS NULL AND job_id IS NULL "
            "AND queue_occurrence_count=1 AND first_queue_offset IS NOT NULL "
            "AND last_queue_offset<=? ORDER BY first_queue_offset LIMIT 100", (indexed_offset,),
        )
        records = [_row_mapping(cursor, row) for row in cursor.fetchmany(100)]
        repaired = 0
        if not records:
            return repaired
        scanned = 0
        with self.path.open("rb") as stream:
            if self._file_identity(os.fstat(stream.fileno())) != identity:
                raise CommandQueueIndexStale("command queue changed before archive recovery")
            for record in records:
                start, end = record["first_queue_offset"], record["last_queue_offset"]
                if (type(start) is not int or type(end) is not int or not 0 <= start < end <= indexed_offset
                        or end - start > self.SCAN_BYTES or scanned + end - start > self.SCAN_BYTES):
                    continue
                stream.seek(start)
                raw = stream.read(end - start)
                scanned += len(raw)
                if len(raw) != end - start or not raw.endswith(b"\n") or raw.count(b"\n") != 1:
                    raise CommandQueueIndexStale("indexed archive offset no longer matches queue")
                try:
                    envelope = json.loads(raw)
                except (ValueError, TypeError) as exc:
                    raise CommandQueueIndexStale("indexed archive JSON is invalid") from exc
                if not isinstance(envelope, dict) or envelope.get("command_id") != record["command_id"]:
                    raise CommandQueueIndexStale("indexed archive identity no longer matches queue")
                link = self._pre_authority_archive_link(cursor, envelope, record)
                if link is None:
                    continue
                cursor.execute(
                    "UPDATE ls_go_command_identities SET task_id=?,job_id=?,updated_at=? "
                    "WHERE command_id=? AND canonical_payload_sha256=? AND task_id IS NULL AND job_id IS NULL",
                    (*link, utc_now_iso(), record["command_id"], record["canonical_payload_sha256"]),
                )
                if cursor.rowcount != 1:
                    raise CommandQueueIndexStale("archive identity changed during repair")
                repaired += 1
        return repaired

    def _record_line(self, cursor: Any, raw_line: bytes, start: int, end: int) -> None:
        try:
            envelope = json.loads(raw_line.decode("utf-8", errors="strict"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise CommandQueueIndexStale(
                f"command queue contains invalid JSON at byte {start}"
            ) from exc
        if not isinstance(envelope, dict) or not str(envelope.get("command_id") or ""):
            raise CommandQueueIndexStale(
                f"command queue contains an unidentified envelope at byte {start}"
            )
        command_id = str(envelope["command_id"])
        computed_hash = _command_payload_sha256(envelope)
        declared_hash = str(envelope.get("canonical_payload_sha256") or computed_hash)
        cursor.execute(
            "SELECT canonical_payload_sha256, job_id, task_id FROM ls_go_command_identities WHERE command_id = ?",
            (command_id,),
        )
        existing = cursor.fetchone()
        if declared_hash != computed_hash:
            # Only recognise an existing terminal v1 archival record. Never
            # create an identity or grant execution from a legacy digest.
            record = _row_mapping(cursor, existing) if existing else {}
            legacy = _command_contract(envelope)
            legacy.pop("action_type", None)
            eligible = (
                envelope.get("schema_version") == "lightspeed-go-command-v1"
                and not any(key in envelope for key in (
                    "action_type", "action_payload", "frontier_request", "frontier_authenticated_actor"
                ))
                and record.get("canonical_payload_sha256") == declared_hash
                and type(record.get("job_id")) is int
                and type(record.get("task_id")) is int
                and _canonical_sha256(legacy) == declared_hash
            )
            if eligible:
                cursor.execute(
                    "SELECT task_id, status, params_json FROM jobs WHERE id = ? AND job_type = ?",
                    (record["job_id"], "ls_go_command"),
                )
                job = cursor.fetchone()
                linked = _row_mapping(cursor, job) if job else {}
                cursor.execute("SELECT status FROM tasks WHERE id = ?", (record["task_id"],))
                task = cursor.fetchone()
                task_record = _row_mapping(cursor, task) if task else {}
                try:
                    params = json.loads(linked.get("params_json") or "{}")
                except (ValueError, TypeError):
                    params = None
                eligible = (
                    linked.get("task_id") == record["task_id"]
                    and linked.get("status") in {"completed", "blocked", "held"}
                    and task_record.get("status") == linked.get("status")
                    and isinstance(params, dict)
                    and params.get("command_id") == command_id
                )
            if not eligible:
                raise CommandQueueIndexStale(
                    f"command queue payload hash mismatch for {command_id!r}"
                )
            computed_hash = declared_hash
        if existing:
            existing_hash = str(_row_mapping(cursor, existing)["canonical_payload_sha256"])
            if existing_hash != computed_hash:
                raise CommandQueueIndexStale(
                    f"command queue contains conflicting content for {command_id!r}"
                )
            cursor.execute(
                "UPDATE ls_go_command_identities "
                "SET queue_occurrence_count = queue_occurrence_count + 1, "
                "queue_state = ?, first_queue_offset = COALESCE(first_queue_offset, ?), "
                "last_queue_offset = ?, updated_at = ? WHERE command_id = ?",
                (
                    str(envelope.get("state") or "indexed"),
                    start,
                    end,
                    utc_now_iso(),
                    command_id,
                ),
            )
            return
        cursor.execute(
            "INSERT INTO ls_go_command_identities "
            "(command_id, canonical_payload_sha256, queue_state, queue_occurrence_count, "
            "first_queue_offset, last_queue_offset, created_at, updated_at) "
            "VALUES (?, ?, ?, 1, ?, ?, ?, ?)",
            (
                command_id,
                computed_hash,
                str(envelope.get("state") or "indexed"),
                start,
                end,
                utc_now_iso(),
                utc_now_iso(),
            ),
        )

    def advance_connection(self, connection: Any) -> dict[str, Any]:
        cursor = connection.cursor()
        self._require_schema(cursor)
        state = self._state(cursor)
        queue_path = str(self.path.absolute())
        try:
            before = self.path.stat()
        except FileNotFoundError:
            if state and int(state.get("observed_size") or 0) > 0:
                raise CommandQueueIndexStale("command queue disappeared after indexing began")
            return {"complete": True, "offset": 0, "size": 0, "scanned_bytes": 0}

        identity = self._file_identity(before)
        offset = int(state.get("indexed_offset") or 0) if state else 0
        if state:
            if str(state.get("queue_path") or "") != queue_path:
                raise CommandQueueIndexStale("canonical command queue path changed")
            stored_identity = (int(state.get("device") or 0), int(state.get("inode") or 0))
            if stored_identity != identity:
                raise CommandQueueIndexStale("command queue file identity changed")
            if int(before.st_size) < offset or int(before.st_size) < int(
                state.get("observed_size") or 0
            ):
                raise CommandQueueIndexStale("command queue was truncated")
            if (
                int(before.st_size) == int(state.get("observed_size") or 0)
                and int(before.st_mtime_ns) != int(state.get("observed_mtime_ns") or 0)
            ):
                raise CommandQueueIndexStale("command queue changed without an append")

        remaining = int(before.st_size) - offset
        read_size = min(max(0, remaining), self.SCAN_BYTES)
        chunk = b""
        opened_identity = identity
        if read_size:
            with self.path.open("rb") as stream:
                opened_identity = self._file_identity(os.fstat(stream.fileno()))
                stream.seek(offset)
                chunk = stream.read(read_size)
        if opened_identity != identity or len(chunk) != read_size:
            raise CommandQueueIndexStale("command queue changed during bounded indexing")

        complete = offset + len(chunk) >= int(before.st_size)
        consumed = len(chunk)
        if chunk and not complete:
            newline = chunk.rfind(b"\n")
            if newline < 0:
                raise CommandQueueIndexStale("command queue record exceeds bounded line size")
            consumed = newline + 1
            chunk = chunk[:consumed]
        if complete and chunk and not chunk.endswith(b"\n"):
            raise CommandQueueIndexStale("command queue ends with an incomplete JSONL record")

        position = offset
        for raw_line in chunk.split(b"\n"):
            if not raw_line:
                position += 1
                continue
            end = position + len(raw_line) + 1
            self._record_line(cursor, raw_line.rstrip(b"\r"), position, end)
            position = end
        indexed_offset = offset + consumed
        after = self.path.stat()
        if self._file_identity(after) != identity or int(after.st_size) < int(before.st_size):
            raise CommandQueueIndexStale("command queue changed during bounded indexing")
        complete = indexed_offset >= int(after.st_size)
        repaired_archives = self._repair_indexed_archives(cursor, identity, indexed_offset) if complete else 0
        final_stat = self.path.stat()
        if (self._file_identity(final_stat) != identity or final_stat.st_size != after.st_size
                or final_stat.st_mtime_ns != after.st_mtime_ns):
            raise CommandQueueIndexStale("command queue changed during archive recovery")
        cursor.execute(
            "INSERT INTO ls_go_command_queue_state "
            "(queue_key, queue_path, device, inode, indexed_offset, observed_size, "
            "observed_mtime_ns, complete, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) "
            "ON CONFLICT(queue_key) DO UPDATE SET queue_path=excluded.queue_path, "
            "device=excluded.device, inode=excluded.inode, indexed_offset=excluded.indexed_offset, "
            "observed_size=excluded.observed_size, observed_mtime_ns=excluded.observed_mtime_ns, "
            "complete=excluded.complete, updated_at=excluded.updated_at",
            (
                self.QUEUE_KEY,
                queue_path,
                identity[0],
                identity[1],
                indexed_offset,
                int(after.st_size),
                int(after.st_mtime_ns),
                1 if complete else 0,
                utc_now_iso(),
            ),
        )
        return {
            "complete": complete,
            "offset": indexed_offset,
            "size": int(after.st_size),
            "scanned_bytes": consumed,
            **({"archival_links_repaired": repaired_archives} if repaired_archives else {}),
        }

    def synchronize(self) -> dict[str, Any]:
        if not self.db:
            raise CommandDatabaseUnavailable("canonical command database is unavailable")
        try:
            with self.db.get_connection() as connection:
                connection.execute("BEGIN IMMEDIATE")
                progress = self.advance_connection(connection)
        except (CommandDatabaseUnavailable, CommandQueueIndexStale):
            raise
        except Exception as exc:
            raise CommandDatabaseUnavailable(
                f"canonical command database read failed: {type(exc).__name__}"
            ) from exc
        if not progress["complete"]:
            raise CommandQueueIndexPreparing(
                f"bounded command identity index preparing: "
                f"{progress['offset']}/{progress['size']} bytes"
            )
        return progress


def _row_mapping(cursor: Any, row: Any) -> dict[str, Any]:
    if row is None:
        return {}
    if isinstance(row, dict):
        return dict(row)
    try:
        return dict(row)
    except (TypeError, ValueError):
        columns = [item[0] for item in (cursor.description or [])]
        return dict(zip(columns, row))


def _validated_command_id(command_id: str) -> str:
    value = str(command_id or "")
    if not _COMMAND_ID_PATTERN.fullmatch(value):
        raise ValueError(
            "command_id must use 1-96 ASCII letters, digits, dot, underscore, colon, or hyphen"
        )
    return value


def _scope_tokens(value: str) -> list[str]:
    return [
        token
        for token in re.split(r"[^a-z0-9+_.:-]+", value.casefold())
        if len(token) >= 3
    ]


_NEGATED_SAFEGUARD_SPAN = re.compile(
    r"\b(?:do\s+not|don't|never)\b"
    r"(?:(?!\b(?:but|however|instead|then)\b)[^.!?\n])*",
    re.IGNORECASE,
)


def _without_negated_safeguards(value: str) -> str:
    """Remove explicit negative guard clauses before prohibited-action matching.

    Owner instructions commonly restate the hold boundary (for example,
    ``Do not publish, deploy, or delete files``).  Those clauses describe what
    must *not* happen and should not be treated as action requests.  Contrast
    words terminate the removal so a positive clause such as ``but deploy the
    site`` remains visible to the fail-closed matcher.
    """

    return _NEGATED_SAFEGUARD_SPAN.sub(" ", value)


def _authority_scope_allows(
    *,
    authorised_scope: str,
    requested_scope: str,
    target_floor: str,
    execution_mode: str,
) -> bool:
    authority = authorised_scope.casefold()
    requested = requested_scope.casefold()
    floor = target_floor.casefold()
    if requested and requested in authority:
        return True
    if floor and floor in authority:
        return True
    if "all floors" in authority or "all known" in authority:
        return True
    authority_tokens = set(_scope_tokens(authorised_scope))
    requested_tokens = set(_scope_tokens(requested_scope or target_floor))
    return bool(requested_tokens) and requested_tokens.issubset(authority_tokens)


def _authority_scope_prohibits(
    *,
    prohibited_scope: str,
    requested_scope: str,
    title: str,
    instruction: str,
) -> bool:
    requested = _without_negated_safeguards(
        f"{requested_scope} {title} {instruction}"
    ).casefold()
    requested_tokens = set(_scope_tokens(requested))
    for item in re.split(r"[,;\n]+", prohibited_scope):
        normalized = " ".join(item.casefold().split()).strip()
        if len(normalized) >= 4 and normalized in requested:
            return True
        prohibited_tokens = _scope_tokens(normalized)
        if "without" in prohibited_tokens:
            prohibited_tokens = prohibited_tokens[:prohibited_tokens.index("without")]
        remaining_requested = set(requested_tokens)
        unmatched_prohibited: list[str] = []
        for token in prohibited_tokens:
            if token in remaining_requested:
                remaining_requested.remove(token)
            else:
                unmatched_prohibited.append(token)
        fuzzy_match_failed = False
        for token in unmatched_prohibited:
            requested_token = next(
                (
                    candidate
                    for candidate in remaining_requested
                    if (
                        len(token) >= 5
                        and len(candidate) >= 5
                        and (candidate.startswith(token[:5]) or token.startswith(candidate[:5]))
                    )
                ),
                None,
            )
            if requested_token is None:
                fuzzy_match_failed = True
                break
            remaining_requested.remove(requested_token)
        if prohibited_tokens and not fuzzy_match_failed:
            return True
    return False


def _validated_authority_contract(
    body: dict[str, Any],
    *,
    target_floor: str,
    title: str,
    instruction: str,
    execution_mode: str,
) -> dict[str, str]:
    values = {
        "canonical_gate_id": _bounded(body.get("canonical_gate_id"), maximum=160, required=True),
        "owner_decision_ref": _bounded(body.get("owner_decision_ref"), maximum=160, required=True),
        "core_acceptance_ref": _bounded(body.get("core_acceptance_ref"), maximum=160, required=True),
        "approval_or_hold_state": _bounded(
            body.get("approval_or_hold_state"),
            maximum=40,
            required=True,
        ).casefold(),
        "authorised_scope": _bounded(body.get("authorised_scope"), maximum=1000, required=True),
        "prohibited_scope": _bounded(body.get("prohibited_scope"), maximum=1000, required=True),
        "requested_scope": _bounded(body.get("requested_scope") or target_floor, maximum=1000, required=True),
    }
    if values["approval_or_hold_state"] not in APPROVED_AUTHORITY_STATES:
        raise HTTPException(status_code=403, detail="Owner authority is not approved")
    if _authority_scope_prohibits(
        prohibited_scope=values["prohibited_scope"],
        requested_scope=values["requested_scope"],
        title=title,
        instruction=instruction,
    ):
        raise HTTPException(status_code=403, detail="Command falls within prohibited scope")
    if not _authority_scope_allows(
        authorised_scope=values["authorised_scope"],
        requested_scope=values["requested_scope"],
        target_floor=target_floor,
        execution_mode=execution_mode,
    ):
        raise HTTPException(status_code=403, detail="Command is outside authorised scope")
    return values


def _escaped_like_literal(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _find_command_database_state_connection(
    connection: Any,
    command_id: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Return exact state; SQL errors propagate and can never mean not-found."""
    command_id = _validated_command_id(command_id)
    cursor = connection.cursor()
    cursor.execute(
        "SELECT task_id, job_id FROM ls_go_command_identities WHERE command_id = ?",
        (command_id,),
    )
    identity = _row_mapping(cursor, cursor.fetchone())
    task: dict[str, Any] = {}
    if identity.get("task_id") is not None:
        cursor.execute("SELECT * FROM tasks WHERE id = ?", (identity["task_id"],))
        task = _row_mapping(cursor, cursor.fetchone())
    else:
        escaped_command_id = _escaped_like_literal(command_id)
        cursor.execute(
            "SELECT * FROM tasks WHERE metadata_json LIKE ? ESCAPE '\\' "
            "ORDER BY id ASC LIMIT ?",
            (f'%"command_id"%{escaped_command_id}%', _LEGACY_COMMAND_LOOKUP_LIMIT),
        )
        exact: list[dict[str, Any]] = []
        for row in cursor.fetchmany(_LEGACY_COMMAND_LOOKUP_LIMIT):
            candidate = _row_mapping(cursor, row)
            try:
                metadata = json.loads(candidate.get("metadata_json") or "{}")
            except (TypeError, json.JSONDecodeError):
                continue
            if str(metadata.get("command_id") or "") == command_id:
                exact.append(candidate)
        task = next(
            (
                item
                for item in exact
                if str(item.get("status") or "").lower() in _TERMINAL_COMMAND_STATES
            ),
            exact[0] if exact else {},
        )
    if not task:
        return {}, {}

    job: dict[str, Any] = {}
    if identity.get("job_id") is not None:
        cursor.execute("SELECT * FROM jobs WHERE id = ?", (identity["job_id"],))
        job = _row_mapping(cursor, cursor.fetchone())
    else:
        cursor.execute(
            "SELECT * FROM jobs WHERE task_id = ? AND job_type = ? "
            "ORDER BY id ASC LIMIT ?",
            (task.get("id"), "ls_go_command", _LEGACY_COMMAND_LOOKUP_LIMIT),
        )
        jobs = [
            _row_mapping(cursor, row)
            for row in cursor.fetchmany(_LEGACY_COMMAND_LOOKUP_LIMIT)
        ]
        job = next(
            (
                item
                for item in jobs
                if str(item.get("status") or "").lower() in _TERMINAL_COMMAND_STATES
            ),
            jobs[0] if jobs else {},
        )
    if job and "job_id" not in job:
        job["job_id"] = job.get("id")
    return task, job


def _find_command_database_state(
    db: Any,
    command_id: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    if not db:
        raise CommandDatabaseUnavailable("canonical command database is unavailable")
    try:
        with db.get_connection() as connection:
            return _find_command_database_state_connection(connection, command_id)
    except CommandDatabaseUnavailable:
        raise
    except Exception as exc:
        raise CommandDatabaseUnavailable(
            f"canonical command database lookup failed: {type(exc).__name__}"
        ) from exc


def _terminal_command_state(task: dict[str, Any], job: dict[str, Any]) -> str | None:
    for state in (task.get("status"), job.get("status")):
        normalized = str(state or "").lower()
        if normalized in _TERMINAL_COMMAND_STATES:
            return str(state)
    return None


def _create_command_task(
    connection: Any,
    accepted: dict[str, Any],
    artifact_ref: str,
    canonical_payload_sha256: str,
) -> int:
    metadata_json = json.dumps(
        {
            "schema_version": accepted["schema_version"],
            "command_id": accepted["command_id"],
            "canonical_payload_sha256": canonical_payload_sha256,
            "source": "LS GO",
            "target_floor": accepted["target_floor"],
            "oversight_floor": "Achilles",
            "execution_mode": accepted["execution_mode"],
            "action_type": accepted.get("action_type"),
            **(
                {"action_payload": accepted["action_payload"]}
                if "action_payload" in accepted
                else {}
            ),
            **({"frontier_request": accepted["frontier_request"]}
               if "frontier_request" in accepted else {}),
            **({"frontier_authenticated_actor": accepted["frontier_authenticated_actor"]}
               if "frontier_authenticated_actor" in accepted else {}),
            "proof_required": True,
            "public_safe": True,
            "canonical_gate_id": accepted["canonical_gate_id"],
            "owner_decision_ref": accepted["owner_decision_ref"],
            "core_acceptance_ref": accepted["core_acceptance_ref"],
            "approval_or_hold_state": accepted["approval_or_hold_state"],
            "authorised_scope": accepted["authorised_scope"],
            "prohibited_scope": accepted["prohibited_scope"],
            "requested_scope": accepted["requested_scope"],
            "artifact_ref": artifact_ref,
        },
        ensure_ascii=False,
    )
    now = accepted["accepted_utc"]
    cursor = connection.cursor()
    cursor.execute(
        "INSERT INTO tasks (title, description, project_id, status, priority, created_at, updated_at, metadata_json) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (
            accepted["title"],
            accepted["instruction"],
            "LS-GO",
            accepted["state"],
            accepted["priority"],
            now,
            now,
            metadata_json,
        ),
    )
    return int(cursor.lastrowid)


def _create_command_job(
    connection: Any,
    accepted: dict[str, Any],
    artifact_ref: str,
    canonical_payload_sha256: str,
    task_id: int,
) -> dict[str, Any]:
    cursor = connection.cursor()
    cursor.execute("PRAGMA table_info(jobs)")
    columns = {
        str(row.get("name") if isinstance(row, dict) else row[1])
        for row in cursor.fetchall()
    }
    params_json = json.dumps(
        {
            "command_id": accepted["command_id"],
            "canonical_payload_sha256": canonical_payload_sha256,
            "instruction": accepted["instruction"],
            "execution_mode": accepted["execution_mode"],
            "oversight_floor": "Achilles",
            **({"action_type": accepted["action_type"]} if accepted.get("action_type") else {}),
            **(
                {"action_payload": accepted["action_payload"]}
                if "action_payload" in accepted
                else {}
            ),
            **({"frontier_request": accepted["frontier_request"]}
               if "frontier_request" in accepted else {}),
            **({"frontier_authenticated_actor": accepted["frontier_authenticated_actor"]}
               if "frontier_authenticated_actor" in accepted else {}),
            "execute": accepted["execution_mode"] == "queue",
            "allow_heavy": False,
            "canonical_gate_id": accepted["canonical_gate_id"],
            "owner_decision_ref": accepted["owner_decision_ref"],
            "core_acceptance_ref": accepted["core_acceptance_ref"],
            "approval_or_hold_state": accepted["approval_or_hold_state"],
            "authorised_scope": accepted["authorised_scope"],
            "prohibited_scope": accepted["prohibited_scope"],
            "requested_scope": accepted["requested_scope"],
        },
        ensure_ascii=False,
    )
    metadata_json = json.dumps(
        {
            "tags": ["ls-go", "achilles", str(accepted["target_floor"]).lower()],
            "inputs": [{"kind": "command_envelope", "path": artifact_ref}],
        },
        ensure_ascii=False,
    )
    values_by_column: dict[str, Any] = {
        "job_type": "ls_go_command",
        "params_json": params_json,
        "status": accepted["state"],
        "created_at": accepted["accepted_utc"],
        "tool_key": "ls_go_command",
        "z_context": accepted["target_floor"],
        "task_id": task_id,
        "project_id": "LS-GO",
        "metadata_json": metadata_json,
    }
    insert_columns = [name for name in values_by_column if name in columns]
    cursor.execute(
        f"INSERT INTO jobs ({', '.join(insert_columns)}) "
        f"VALUES ({', '.join(['?'] * len(insert_columns))})",
        tuple(values_by_column[name] for name in insert_columns),
    )
    job_id = int(cursor.lastrowid)
    return {
        "job_id": job_id,
        "job_type": "ls_go_command",
        "tool_key": "ls_go_command",
        "z_context": accepted["target_floor"],
        "status": accepted["state"],
    }


def _submit_command_transaction(
    db: Any,
    command_index: _PersistentCommandEnvelopeIndex,
    shell_root: Path,
    accepted: dict[str, Any],
    canonical_payload_sha256: str,
) -> dict[str, Any]:
    """Serialize identity, queue append, task, and job through one DB writer lock."""
    if not db:
        raise CommandDatabaseUnavailable("canonical command database is unavailable")
    artifact_ref = str(_queue_path(shell_root))
    try:
        with db.get_connection() as connection:
            connection.execute("BEGIN IMMEDIATE")
            progress = command_index.advance_connection(connection)
            if not progress["complete"]:
                return {"index_pending": progress}

            cursor = connection.cursor()
            cursor.execute(
                "SELECT * FROM ls_go_command_identities WHERE command_id = ?",
                (accepted["command_id"],),
            )
            identity = _row_mapping(cursor, cursor.fetchone())
            if identity:
                if str(identity["canonical_payload_sha256"]) != canonical_payload_sha256:
                    raise CommandIdentityConflict(
                        f"command_id {accepted['command_id']!r} already identifies different content"
                    )
                task, job = _find_command_database_state_connection(
                    connection,
                    accepted["command_id"],
                )
                terminal_state = _terminal_command_state(task, job)
                repair_performed = False
                if terminal_state is None:
                    if not task:
                        task_id = _create_command_task(
                            connection,
                            accepted,
                            artifact_ref,
                            canonical_payload_sha256,
                        )
                        task = {"id": task_id, "status": accepted["state"]}
                        repair_performed = True
                    if not job:
                        job = _create_command_job(
                            connection,
                            accepted,
                            artifact_ref,
                            canonical_payload_sha256,
                            int(task["id"]),
                        )
                        repair_performed = True
                    cursor.execute(
                        "UPDATE ls_go_command_identities SET task_id = ?, job_id = ?, "
                        "updated_at = ? WHERE command_id = ?",
                        (
                            task.get("id"),
                            job.get("job_id") or job.get("id"),
                            utc_now_iso(),
                            accepted["command_id"],
                        ),
                    )
                state = str(
                    terminal_state
                    or task.get("status")
                    or job.get("status")
                    or identity.get("queue_state")
                    or accepted["state"]
                )
                return {
                    "accepted": True,
                    "idempotent_replay": True,
                    "repair_performed": repair_performed,
                    "command_id": accepted["command_id"],
                    "canonical_payload_sha256": canonical_payload_sha256,
                    "task_id": task.get("id"),
                    "job": job or None,
                    "state": state,
                    "artifact_ref": artifact_ref,
                    "detail": (
                        "Existing immutable envelope reconciled to exactly one database lifecycle."
                        if repair_performed
                        else "Existing immutable command state returned; no queue, task, or job was created."
                    ),
                }

            now = utc_now_iso()
            cursor.execute(
                "INSERT INTO ls_go_command_identities "
                "(command_id, canonical_payload_sha256, queue_state, queue_occurrence_count, "
                "created_at, updated_at) VALUES (?, ?, 'reserved', 0, ?, ?)",
                (accepted["command_id"], canonical_payload_sha256, now, now),
            )
            _append_queue(shell_root, accepted)
            progress = command_index.advance_connection(connection)
            if not progress["complete"]:
                raise CommandQueueIndexStale(
                    "new command append exceeded the bounded identity-index window"
                )
            task_id = _create_command_task(
                connection,
                accepted,
                artifact_ref,
                canonical_payload_sha256,
            )
            job = _create_command_job(
                connection,
                accepted,
                artifact_ref,
                canonical_payload_sha256,
                task_id,
            )
            cursor.execute(
                "UPDATE ls_go_command_identities SET queue_state = ?, task_id = ?, "
                "job_id = ?, updated_at = ? WHERE command_id = ?",
                (
                    accepted["state"],
                    task_id,
                    job["job_id"],
                    utc_now_iso(),
                    accepted["command_id"],
                ),
            )
            return {
                "accepted": True,
                "idempotent_replay": False,
                "repair_performed": False,
                "command_id": accepted["command_id"],
                "canonical_payload_sha256": canonical_payload_sha256,
                "task_id": task_id,
                "job": job,
                "state": accepted["state"],
                "artifact_ref": artifact_ref,
                "detail": "Command persisted and routed to one transactional Desktop lifecycle.",
            }
    except (CommandIdentityConflict, CommandQueueIndexStale, CommandIdentitySchemaUnavailable):
        raise
    except Exception as exc:
        raise CommandDatabaseUnavailable(
            f"canonical command transaction failed: {type(exc).__name__}"
        ) from exc


def _read_pinned_atlas_row(*, stamp, expected_index, expected_occurrence, query,
                           task_id, recheck):
    """Optional host-pinned local review carrier; never trust request-supplied paths."""
    import zipfile
    root = os.environ.get("LIGHTSPEED_ATLAS_REVIEW_ROOT", "")
    pin = os.environ.get("LIGHTSPEED_ATLAS_REVIEW_DESCRIPTOR_SHA256", "")
    workset = os.environ.get("LIGHTSPEED_ATLAS_REVIEW_WORKSET_SHA256", "")
    if not any((root, pin, workset)):
        return None
    if (not root or not Path(root).is_absolute()
            or not re.fullmatch(r"[a-f0-9]{64}", pin)
            or not re.fullmatch(r"[a-f0-9]{64}", workset)
            or workset != expected_index):
        raise CGXCrossAnalysisError("atlas carrier host pin mismatch")
    recheck()
    folder = Path(root).resolve(strict=True)
    stem = "CGX_Atlas_Review_" + pin[:12]
    descriptor_path = (folder / (stem + ".json")).resolve(strict=True)
    archive_path = (folder / (stem + ".zip")).resolve(strict=True)
    if (descriptor_path.parent != folder or archive_path.parent != folder
            or archive_path.stat().st_size > 16*1024*1024):
        raise CGXCrossAnalysisError("atlas carrier outside bounded host root")
    with descriptor_path.open("rb") as stream:
        body = stream.read(256*1024+1)
    if len(body)>256*1024 or hashlib.sha256(body).hexdigest()!=pin:
        raise CGXCrossAnalysisError("atlas descriptor pin mismatch")
    try:
        descriptor=json.loads(body)
        entry=descriptor["entries"][query]
        if (descriptor["source_revision"]!=stamp or entry["sha256"]!=expected_occurrence
                or descriptor["task_id"]!="atlas-closure"):
            raise CGXCrossAnalysisError("atlas carrier source binding mismatch")
        def allowed(t,k,r,scope,digest):
            return (t=="atlas-closure" and k==query and r==stamp
                    and scope=="owner-session-review" and digest==pin and recheck())
        with archive_path.open("rb") as stream:
            if os.fstat(stream.fileno()).st_size>16*1024*1024:
                raise CGXCrossAnalysisError("atlas carrier size budget")
            with zipfile.ZipFile(stream) as z:
                values,receipt=hydrate_review_collection(z,descriptor,pin,
                    task_id="atlas-closure",source_revision=stamp,
                    scope_revision="owner-session-review",selected=[query],
                    max_bytes=65536,authorise=allowed)
        recheck()
        data=values[query]
        if hashlib.sha256(data).hexdigest()!=expected_occurrence:
            raise CGXCrossAnalysisError("atlas occurrence revision mismatch")
        return data,{**receipt,"task_id":task_id,"collection_task_id":"atlas-closure",
                     "source_sha256":stamp,"workset_sha256":workset,
                     "execution_authorized":False,"physical_instances_qualified":0}
    except (KeyError,TypeError,ValueError,zipfile.BadZipFile,RuntimeError) as exc:
        raise CGXCrossAnalysisError("atlas carrier invalid or unavailable") from exc


def create_app(root: Path | str, *, services=None) -> FastAPI:
    # Preserve the stable D:\LightSpeed operator namespace. Path.resolve()
    # follows the App junction to its C-drive backing target and makes one
    # physical shell appear to be a second authority in status receipts.
    shell_root = Path(root).absolute()
    db, storage = _try_get_services(shell_root) if services is None else services
    credential_store = (
        CredentialStore(db)
        if callable(getattr(db, "execute_query", None))
        and callable(getattr(db, "execute_update", None))
        else None
    )
    owner_sessions = OwnerSessionStore()
    owner_username = os.environ.get(OWNER_USERNAME_ENV, "NCNB").strip() or "NCNB"

    def current_credential_status() -> dict[str, Any]:
        if credential_store is None:
            return {
                "configured": False,
                "username": owner_username,
                "state": "database_unavailable",
            }
        try:
            status = credential_status(credential_store.read_record(owner_username))
        except CredentialUnavailable as exc:
            return {
                "configured": False,
                "username": owner_username,
                "state": "migration_required",
                "detail": str(exc),
            }
        return {**status, "state": "configured" if status.get("configured") else "bootstrap_required"}

    def achilles_reference_path(username: str) -> Path:
        configured = os.environ.get("LIGHTSPEED_DATA_ROOT", "").strip()
        data_root = Path(configured) if configured else shell_root.parent / "Data"
        return data_root / "runtime_exports" / "achilles_pa" / f"credential_{username}.json"
    command_identity_migration: dict[str, Any] = {
        "state": "held",
        "detail": "canonical_queue_indexes gate is not operator-authorized",
    }
    if _canonical_queue_index_gate_authorized(shell_root):
        ensure_schema = getattr(db, "ensure_ls_go_command_identity_schema", None)
        if callable(ensure_schema):
            try:
                ensure_schema()
                command_identity_migration = {
                    "state": "available",
                    "detail": "additive command identity schema verified in canonical database",
                }
            except Exception as exc:
                command_identity_migration = {
                    "state": "unavailable",
                    "detail": f"{type(exc).__name__}: {exc}",
                }
        else:
            command_identity_migration = {
                "state": "unavailable",
                "detail": "canonical database service does not expose the reviewed migration",
            }
    command_index = _PersistentCommandEnvelopeIndex(db, _queue_path(shell_root))
    project_pipeline = ProjectPipeline(shell_root)
    representation_edge = build_representation_edge_store(shell_root)
    representation_edge_error: str | None = None
    if representation_edge.enabled:
        review_queue, decisions, outbox = representation_review_paths(shell_root)
        try:
            representation_edge.seed_proof_graphs(
                review_queue_path=review_queue,
                decision_path=decisions,
                local_outbox=outbox,
            )
        except Exception as exc:
            representation_edge_error = f"{type(exc).__name__}: {exc}"
    configured_remote_origins = _configured_remote_origins()
    app = FastAPI(
        title="LightSpeed GO Desktop Bridge",
        description="Local-only, Achilles-governed command, project and review bridge for LS GO.",
        version="1.2.0",
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_allowed_origins(),
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=[
            "Content-Type",
            "X-LightSpeed-Owner-Confirmation",
            "X-LightSpeed-Session",
            "X-LightSpeed-Password-Change",
        ],
        max_age=600,
    )

    @app.get("/api/v1/status")
    async def status():
        # Merovingian materializes these receipts on its own interval. A health
        # request must stay read-only and must not rescan the complete project
        # tree or create review packets.
        registry = project_pipeline.latest_snapshot()
        health = registry.get("health") or {}
        health_details = health.get("details") or {}
        supervisor = _supervisor_status(shell_root)
        merovingian_healthy = health.get("status") == "pass" and bool(supervisor.get("alive"))
        core_services_healthy = bool(db) and bool(storage) and merovingian_healthy
        credential = current_credential_status()
        legacy_confirmation = bool(os.environ.get(OWNER_CONFIRMATION_ENV, "").strip())
        local_node_id = (
            os.environ.get("LIGHTSPEED_NODE_ID")
            or os.environ.get("COMPUTERNAME")
            or "local-node"
        )
        root_registry_ready = False
        writable_root_registered = False
        root_registry_ref = os.environ.get("LIGHTSPEED_NODE_ROOT_REGISTRY", "").strip()
        if root_registry_ref:
            try:
                root_registry = load_node_root_registry(root_registry_ref)
                root_registry_ready = root_registry.get("node_id") == local_node_id
                writable_root_registered = any(row["access"] == "read_write" for row in root_registry["roots"])
            except NodeExchangeError:
                root_registry_ready = False
        return JSONResponse(
            {
                "ok": core_services_healthy,
                "time_utc": utc_now_iso(),
                "bridge": "ls-go",
                "root": str(shell_root),
                "services": {
                    "db": bool(db),
                    "storage": bool(storage),
                    "merovingian": merovingian_healthy,
                },
                "auth": {
                    **credential,
                    "configured": bool(credential.get("configured") or legacy_confirmation),
                    "mode": (
                        "username_password_session"
                        if credential.get("configured")
                        else "legacy_owner_confirmation_header"
                    ),
                },
                "remote_access": _remote_access_status(
                    credential, configured_remote_origins
                ),
                "merovingian": {
                    "status": "pass" if merovingian_healthy else "unavailable",
                    "receipt": str(project_pipeline.health_path),
                    "supervisor": supervisor,
                    "project_summary": registry.get("summary") or {},
                    "cleanup_summary": registry.get("cleanup_summary") or {},
                    "drive_writeback": health_details.get("drive_writeback"),
                    "root_resolution": health_details.get("root_resolution"),
                },
                "resources": health_details.get("resource_guard") or {},
                "agent_floors": health_details.get("agent_floors") or {},
                "canonical_queue_indexes": {
                    "command_identity": command_identity_migration,
                    "review_identity": "canonical_database_tables_or_bounded_fail_closed_fallback",
                },
                "authority_contract": _current_go_authority_contract(shell_root),
                "queue_path": str(_queue_path(shell_root)),
                "review_queue_path": str(project_pipeline.review_queue_path),
                "representation_edge": {
                    **representation_edge.status(),
                    "error": representation_edge_error,
                },
                "test_cascade": {
                    "mode": "corpus_bound",
                    "planning_endpoint": "/api/v1/test-cascade/plan",
                    "activation_state": "prepared_not_activated",
                    "semantic_states": ["blocked", "ready", "underway", "partial", "complete"],
                    "result_policy": "unknown_until_receipted_execution",
                    "dependency_gate": "proof + verified readback + committed receipt",
                    "execution_performed_by_status": False,
                },
                "conversion_planning": {
                    "mode": "source_preserving_R0_R3",
                    "planning_endpoint": "/api/v1/conversion/plan",
                    "authority_transfer": False,
                    "canonical_mutation": False,
                    "unsupported_structure": "Frontier",
                },
                "object_context": {
                    "mode": "current_lineage_read_only",
                    "endpoint": "/api/v1/object-context/{query}",
                    "domains": ["romer", "eco"],
                    "automatic_execution": False,
                    "canonical_mutation": False,
                    "authority_transfer": False,
                },
                "node_exchange": {
                    **build_exchange_status(
                        local_node_id=local_node_id,
                        local_compute_ready=core_services_healthy,
                        verified_carriers=[
                            item.strip()
                            for item in os.environ.get(
                                "LIGHTSPEED_VERIFIED_CARRIERS", ""
                            ).split(",")
                            if item.strip()
                        ],
                        host_root_registry_ready=root_registry_ready,
                        writable_root_registered=writable_root_registered,
                    ),
                    # Configured names are pairing candidates. Verified peers
                    # require a receiver receipt from an independent device.
                    "configured_peer_nodes": list(dict.fromkeys(
                        name for item in os.environ.get("LIGHTSPEED_PEER_NODES", "").split(",")
                        if (name := item.strip()) and name.casefold() != local_node_id.casefold()
                    )),
                    "transfer_planning_endpoint": "/api/v1/node-exchange/transfer/plan",
                    "compute_planning_endpoint": "/api/v1/node-exchange/compute/plan",
                    "execution_route": (
                        "runtime primitives available; web/mobile planning only; "
                        "typed queue activation awaits host node/root registry"
                    ),
                },
                "execution_boundary": "local queue, immutable named artifacts, receipts and review only; no public direct execution",
            }
        )

    @app.get("/api/v1/cgx/surface")
    async def read_cgx_surface(
        selector: str = "LightSpeed",
        owner_session: str | None = Header(default=None, alias="X-LightSpeed-Session"),
    ):
        """Owner-scoped, backend-generated presentation metadata; never dispatch."""
        if not owner_session or credential_store is None:
            raise HTTPException(status_code=403, detail="Owner session required")
        actor = _verified_owner_actor(None, session_token=owner_session,
            credential_store=credential_store, session_store=owner_sessions)
        try:
            surface = build_unispace_surface_manifest(selector)
        except (CapabilityRegistryError, OSError, ValueError) as exc:
            raise HTTPException(status_code=409, detail="CGX selector revision held") from exc
        if _verified_owner_actor(None, session_token=owner_session,
                credential_store=credential_store, session_store=owner_sessions) != actor:
            raise HTTPException(status_code=403, detail="Owner scope changed")
        return JSONResponse(surface, headers={"Cache-Control": "no-store"})

    @app.get("/api/v1/cgx/family/topology")
    async def read_cgx_family_topology(
        owner_session: str | None = Header(default=None, alias="X-LightSpeed-Session"),
    ):
        """Only source identities and content-hash aliases; no hydration or mint."""
        if not owner_session or credential_store is None:
            raise HTTPException(status_code=403, detail="Owner session required")
        actor = _verified_owner_actor(
            None, session_token=owner_session,
            credential_store=credential_store, session_store=owner_sessions,
        )
        try:
            topology = build_cgx_family_topology()
        except (CapabilityRegistryError, ValueError, OSError) as exc:
            raise HTTPException(status_code=409, detail="CGX family source review held") from exc
        if _verified_owner_actor(
            None, session_token=owner_session, credential_store=credential_store,
            session_store=owner_sessions,
        ) != actor:
            raise HTTPException(status_code=403, detail="Owner scope changed")
        return JSONResponse(topology, headers={"Cache-Control": "no-store"})

    @app.post("/api/v1/cgx/temporary-batch/plan")
    async def plan_cgx_temporary_batch(
        body: dict[str, Any],
        owner_session: str | None = Header(default=None, alias="X-LightSpeed-Session"),
    ):
        """Review a task-bound composition; not a mint, lease or execution."""
        if not owner_session or credential_store is None:
            raise HTTPException(status_code=403, detail="Owner session required")
        actor = _verified_owner_actor(None, session_token=owner_session,
            credential_store=credential_store, session_store=owner_sessions)
        allowed = {"selector", "task_id", "run_id", "expected_view_sha256",
                   "role_ids", "route_ids", "cpu_threads", "memory_mib",
                   "max_jobs", "ttl_seconds"}
        if set(body) - allowed:
            raise HTTPException(status_code=400, detail="Unrecognised review fields")
        try:
            candidate = plan_temporary_subagent_batch(**body)
        except (CapabilityRegistryError, TypeError, ValueError) as exc:
            raise HTTPException(status_code=400, detail="Invalid or stale temporary composition") from exc
        if _verified_owner_actor(None, session_token=owner_session,
                credential_store=credential_store, session_store=owner_sessions) != actor:
            raise HTTPException(status_code=403, detail="Owner scope changed")
        return JSONResponse(candidate, headers={"Cache-Control": "no-store"})

    @app.post("/api/v1/cgx/persistence/checkpoint")
    async def write_native_cgx_checkpoint(
        body: dict[str, Any],
        owner_session: str | None = Header(default=None, alias="X-LightSpeed-Session"),
    ):
        """Persist one metadata-only candidate to existing operational_events."""
        if not owner_session or credential_store is None:
            raise HTTPException(status_code=403, detail="Owner session required")
        def verified_owner():
            return _verified_owner_actor(
                None, session_token=owner_session,
                credential_store=credential_store, session_store=owner_sessions,
            )
        verified_owner()
        current_authority = _current_go_authority_contract(shell_root)
        if (current_authority.get("approval_or_hold_state") not in APPROVED_AUTHORITY_STATES
                or "private local review queue" not in str(current_authority.get("authorised_scope", ""))):
            raise HTTPException(status_code=403, detail="Local review authority is held")
        allowed = {"selector", "task_id", "run_id", "expected_view_sha256",
                   "role_ids", "route_ids", "cpu_threads", "memory_mib",
                   "max_jobs", "ttl_seconds"}
        if not body or set(body) - allowed:
            raise HTTPException(status_code=400, detail="Bounded native checkpoint plan required")
        try:
            candidate = plan_temporary_subagent_batch(**body)
            store = host_checkpoint_store(shell_root)
            receipt = persist_checkpoint(store, candidate, verify_owner=verified_owner)
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail="Owner scope changed") from exc
        except (CapabilityRegistryError, NativeCheckpointError, TypeError, ValueError) as exc:
            raise HTTPException(status_code=409, detail="Native checkpoint admission held") from exc
        except (sqlite3.Error, OSError, RuntimeError) as exc:
            raise HTTPException(status_code=503, detail="Canonical checkpoint storage unavailable") from exc
        return JSONResponse(receipt, headers={"Cache-Control": "no-store"})

    @app.get("/api/v1/cgx/persistence/checkpoint/{task_id}/{run_id}")
    async def open_native_cgx_checkpoint(
        task_id: str, run_id: str,
        owner_session: str | None = Header(default=None, alias="X-LightSpeed-Session"),
    ):
        if not owner_session or credential_store is None:
            raise HTTPException(status_code=403, detail="Owner session required")
        def verified_owner():
            return _verified_owner_actor(
                None, session_token=owner_session,
                credential_store=credential_store, session_store=owner_sessions,
            )
        verified_owner()
        try:
            store = host_checkpoint_store(shell_root)
            receipt = read_checkpoint(store, task_id, run_id, verify_owner=verified_owner)
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail="Owner scope changed") from exc
        except NativeCheckpointError as exc:
            raise HTTPException(status_code=409, detail="Checkpoint unavailable or held") from exc
        except (sqlite3.Error, OSError, RuntimeError) as exc:
            raise HTTPException(status_code=503, detail="Canonical checkpoint storage unavailable") from exc
        return JSONResponse(receipt, headers={"Cache-Control": "no-store"})

    @app.post("/api/v1/cgx/persistence/revoke/{task_id}/{run_id}")
    async def revoke_native_cgx_checkpoint(
        task_id: str, run_id: str, body: dict[str, Any],
        owner_session: str | None = Header(default=None, alias="X-LightSpeed-Session"),
    ):
        if not owner_session or credential_store is None:
            raise HTTPException(status_code=403, detail="Owner session required")
        def verified_owner():
            return _verified_owner_actor(
                None, session_token=owner_session,
                credential_store=credential_store, session_store=owner_sessions,
            )
        verified_owner()
        if set(body) != {"expected_candidate_sha256"}:
            raise HTTPException(status_code=400, detail="Exact candidate revision required")
        try:
            store = host_checkpoint_store(shell_root)
            receipt = revoke_checkpoint(
                store, task_id, run_id,
                expected_candidate_sha256=body["expected_candidate_sha256"],
                verify_owner=verified_owner,
            )
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail="Owner scope changed") from exc
        except NativeCheckpointError as exc:
            raise HTTPException(status_code=409, detail="Revocation revision or identity held") from exc
        except (sqlite3.Error, OSError, RuntimeError) as exc:
            raise HTTPException(status_code=503, detail="Canonical checkpoint storage unavailable") from exc
        return JSONResponse(receipt, headers={"Cache-Control": "no-store"})

    @app.get("/api/v1/object-context/{query}")
    async def read_object_context(
        query: str, domain: str | None = None, review_mode: str | None = None,
        task_id: str | None = None, expected_index_sha256: str | None = None,
        expected_occurrence_sha256: str | None = None, expected_source_sha256: str | None = None,
        owner_session: str | None = Header(default=None, alias="X-LightSpeed-Session"),
    ):
        # Retain the legacy lookup; exact source review is owner-session only.
        # No owner-confirmation fallback, no task lease or public grant.
        if review_mode is not None or any(v is not None for v in
                (task_id,expected_index_sha256,expected_occurrence_sha256,expected_source_sha256)):
            if not owner_session or credential_store is None:
                raise HTTPException(status_code=403,detail="Owner session required for source review")
            def owner():
                return _verified_owner_actor(None,session_token=owner_session,
                    credential_store=credential_store,session_store=owner_sessions)
            actor=owner()
            def recheck():
                if owner()!=actor:raise HTTPException(status_code=403,detail="Owner scope changed")
                return True
            if review_mode not in ("twin-index","twin","atlas-index","atlas") or domain is not None:
                raise HTTPException(status_code=400,detail="Invalid source review mode")
            is_index=review_mode.endswith("-index")
            if is_index:
                if query!="index" or any(v is not None for v in
                        (task_id,expected_index_sha256,expected_occurrence_sha256,expected_source_sha256)):
                    raise HTTPException(status_code=400,detail="Invalid index review request")
            else:
                if (not task_id or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}",task_id)
                    or not expected_index_sha256 or not re.fullmatch(r"[a-f0-9]{64}",expected_index_sha256)
                    or not expected_occurrence_sha256 or not re.fullmatch(r"[a-f0-9]{64}",expected_occurrence_sha256)
                    or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}",query)
                    or (review_mode=="atlas" and (not expected_source_sha256 or not re.fullmatch(r"[a-f0-9]{64}",expected_source_sha256)))
                    or (review_mode=="twin" and expected_source_sha256 is not None)):
                    raise HTTPException(status_code=400,detail="Exact source review binding required")
            result={}
            try:
                if review_mode=="twin-index":
                    result={"index":twin_source_review_index()}
                elif review_mode=="twin":
                    def allowed(t,k,s,i,h):
                        return (t==task_id and k==query and s=="owner-session-review"
                                and i==expected_index_sha256 and h==expected_occurrence_sha256 and recheck())
                    context,receipt=resolve_scoped_twin_context(query,task_id=task_id,
                        scope_revision="owner-session-review",expected_index_sha256=expected_index_sha256,
                        expected_occurrence_sha256=expected_occurrence_sha256,authorise=allowed)
                    result={"object_context":context,"review_receipt":receipt}
                else:
                    from lightspeed_runtime.cgx_object_context import REPO_ROOT
                    path=REPO_ROOT/"cgx/component_atlas/component_geometry_atlas_v0_1.json"
                    if not path.resolve().is_relative_to(REPO_ROOT.resolve()):
                        raise CGXCrossAnalysisError("atlas source outside repository")
                    recheck()
                    with path.open("rb") as stream:raw=stream.read(5*1024*1024+1)
                    if not 1<=len(raw)<=5*1024*1024:
                        raise CGXCrossAnalysisError("atlas source budget")
                    import hashlib
                    stamp=hashlib.sha256(raw).hexdigest()
                    if is_index:
                        result={"index":atlas_review_workset(raw,expected_sha256=stamp)}
                    else:
                        if stamp!=expected_source_sha256:
                            raise CGXCrossAnalysisError("atlas source revision mismatch")
                        def allowed(t,k,s,r,i):
                            return (t==task_id and k==query and s==stamp and r=="owner-session-review"
                                    and i==expected_index_sha256 and recheck())
                        pinned=_read_pinned_atlas_row(stamp=stamp,expected_index=expected_index_sha256,
                            expected_occurrence=expected_occurrence_sha256,query=query,
                            task_id=task_id,recheck=recheck)
                        if pinned is None:
                            values,receipt=hydrate_atlas_review_rows(raw,expected_sha256=stamp,
                                expected_workset_sha256=expected_index_sha256,selected=[query],task_id=task_id,
                                scope_revision="owner-session-review",max_bytes=65536,authorise=allowed)
                            data=values[query]
                        else:
                            data,receipt=pinned
                        if hashlib.sha256(data).hexdigest()!=expected_occurrence_sha256:
                            raise CGXCrossAnalysisError("atlas occurrence revision mismatch")
                        result={"atlas_row":json.loads(data),"review_receipt":receipt}
            except (CGXObjectContextError,CGXCrossAnalysisError) as exc:
                raise HTTPException(status_code=409,detail="Source review revision or identity held") from exc
            except PermissionError as exc:
                raise HTTPException(status_code=403,detail="Occurrence review denied") from exc
            except OSError as exc:
                raise HTTPException(status_code=503,detail="Source review unavailable") from exc
            recheck()
            if not is_index:
                result["review_binding"]={"mode":review_mode,"occurrence_id":query,"task_id":task_id,
                    "index_sha256":expected_index_sha256,"occurrence_sha256":expected_occurrence_sha256,
                    "source_sha256":expected_source_sha256}
            return JSONResponse({**result,"owner_session_verified":True,"task_lease_verified":False,
                "execution_performed":False,"external_action_performed":False,
                "canonical_mutation":False,"authority_transfer":False,"native_admitted":False},
                headers={"Cache-Control":"no-store"})
        bounded_query = _bounded(query, maximum=160, required=True)
        bounded_domain = _bounded(domain, maximum=32) if domain else None
        try:
            context = resolve_object_context(bounded_query, domain=bounded_domain)
        except CGXObjectContextError as exc:
            message = str(exc)
            status_code = 409 if "ambiguous" in message.lower() else 404
            raise HTTPException(status_code=status_code, detail=message) from exc
        return JSONResponse(
            {
                "object_context": context,
                "execution_performed": False,
                "external_action_performed": False,
                "canonical_mutation": False,
                "authority_transfer": False,
            }
        )

    @app.post("/api/v1/test-cascade/plan")
    async def plan_test_cascade(body: dict[str, Any]):
        """Compute a bounded semantic cascade projection without executing tests."""
        specs = body.get("tests")
        corpus_snapshot = body.get("corpus_snapshot")
        receipts = body.get("receipts") or {}
        if not isinstance(specs, list) or not 1 <= len(specs) <= 256:
            raise HTTPException(status_code=400, detail="tests must contain 1..256 bounded test specs")
        if not isinstance(corpus_snapshot, dict):
            raise HTTPException(status_code=400, detail="corpus_snapshot must be an object")
        if not isinstance(receipts, dict) or len(receipts) > 256:
            raise HTTPException(status_code=400, detail="receipts must be a bounded object")
        try:
            projection = plan_cascade(specs, corpus_snapshot, receipts)
        except CorpusTestPlanError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return JSONResponse(
            {
                "projection": projection,
                "execution_performed": False,
                "external_action_performed": False,
                "canonical_mutation": False,
                "activation_boundary": "planning/status projection only; execution remains lease- and assurance-gated",
            }
        )

    @app.post("/api/v1/conversion/plan")
    async def plan_file_conversion(body: dict[str, Any]):
        """Plan source-preserving machine-readable conversion without ingest or mutation."""
        requested_outputs = body.get("requested_outputs") or []
        if not isinstance(requested_outputs, list) or len(requested_outputs) > 64:
            raise HTTPException(status_code=400, detail="requested_outputs must be a bounded list")
        try:
            type_registry, conversion_contract, first_file_registry = _load_conversion_contracts(shell_root)
            plan = compile_conversion_plan(
                file_name=body.get("file_name"),
                source_sha256=body.get("source_sha256"),
                source_ref=body.get("source_ref"),
                media_type=body.get("media_type"),
                domain=body.get("domain"),
                semantic_target=body.get("semantic_target"),
                requested_outputs=requested_outputs,
                type_registry=type_registry,
                conversion_contract=conversion_contract,
                first_file_registry=first_file_registry,
            )
        except CGXConversionPlanError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except (FileNotFoundError, json.JSONDecodeError) as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        return JSONResponse(
            {
                "plan": plan,
                "execution_performed": False,
                "external_action_performed": False,
                "canonical_mutation": False,
                "authority_transfer": False,
                "activation_boundary": "planning only; ingest/Resolve/mutation remain separately gated",
            }
        )

    @app.post("/api/v1/node-exchange/transfer/plan")
    async def plan_node_transfer(
        body: dict[str, Any],
        owner_confirmation: str | None = Header(
            default=None,
            alias="X-LightSpeed-Owner-Confirmation",
        ),
        owner_session: str | None = Header(default=None, alias="X-LightSpeed-Session"),
    ):
        """Plan a content-addressed transfer; do not move bytes."""
        _verified_owner_actor(
            owner_confirmation,
            session_token=owner_session,
            credential_store=credential_store,
            session_store=owner_sessions,
        )
        try:
            plan = build_transfer_envelope_from_manifest(
                source_ref=body.get("source_ref"),
                source_sha256=body.get("source_sha256"),
                size_bytes=body.get("size_bytes"),
                file_name=body.get("file_name"),
                source_node_id=body.get("source_node_id"),
                target_node_id=body.get("target_node_id"),
                source_root_id=body.get("source_root_id"),
                target_root_id=body.get("target_root_id"),
                object_id=body.get("object_id"),
            )
        except (NodeExchangeError, TypeError, ValueError) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return JSONResponse(
            {
                "plan": plan,
                "execution_performed": False,
                "authority_transfer": False,
                "canonical_mutation": False,
                "required_execution_lease_class": "DIGITAL_WRITE",
                "activation_boundary": (
                    "planning only; bytes move through an approved node/runtime adapter "
                    "and become compute-eligible only after exact receiver readback"
                ),
            },
            headers={"Cache-Control": "no-store"},
        )

    @app.post("/api/v1/node-exchange/compute/plan")
    async def plan_node_compute(
        body: dict[str, Any],
        owner_confirmation: str | None = Header(
            default=None,
            alias="X-LightSpeed-Owner-Confirmation",
        ),
        owner_session: str | None = Header(default=None, alias="X-LightSpeed-Session"),
    ):
        """Plan delegated computation; do not invoke an executor."""
        _verified_owner_actor(
            owner_confirmation,
            session_token=owner_session,
            credential_store=credential_store,
            session_store=owner_sessions,
        )
        input_receipts = body.get("input_receipts") or []
        resource_budget = body.get("resource_budget") or {}
        if not isinstance(input_receipts, list) or len(input_receipts) > 64:
            raise HTTPException(status_code=400, detail="input_receipts must be a bounded list")
        if not isinstance(resource_budget, dict):
            raise HTTPException(status_code=400, detail="resource_budget must be an object")
        try:
            request = build_compute_request(
                body.get("instruction"),
                task_id=body.get("task_id"),
                run_id=body.get("run_id"),
                target_node_id=body.get("target_node_id"),
                capability_id=body.get("capability_id"),
                lease_ref=body.get("lease_ref"),
                input_receipts=input_receipts,
                project_id=body.get("project_id"),
                resource_budget=resource_budget,
            )
        except (NodeExchangeError, TypeError, ValueError) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return JSONResponse(
            {
                "request": request,
                "execution_performed": False,
                "authority_transfer": False,
                "canonical_mutation": False,
                "required_execution_lease_class": "COMPUTE_ONLY",
                "activation_boundary": (
                    "planning only; execution must enter the existing typed LightSpeed/Cognigrex "
                    "queue and validate the current scoped lease before a registered capability runs"
                ),
            },
            headers={"Cache-Control": "no-store"},
        )

    @app.get("/ls-go/agents", include_in_schema=False)
    def legacy_agent_surface() -> RedirectResponse:
        return RedirectResponse(
            url="http://127.0.0.1:4173/?view=system",
            status_code=307,
        )

    @app.post("/api/v1/auth/login")
    async def owner_login(body: dict[str, Any]):
        if credential_store is None:
            raise HTTPException(status_code=503, detail="Owner credential database is unavailable")
        username = str(body.get("username") or "").strip()
        password = body.get("password")
        if not isinstance(password, str) or len(password) > 1024:
            raise HTTPException(status_code=400, detail="A bounded password is required")
        try:
            status = credential_store.authenticate(username, password)
        except CredentialAuthenticationFailed as exc:
            raise HTTPException(status_code=401, detail=str(exc)) from exc
        except (CredentialError, CredentialUnavailable) as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        scope = "password_change" if status.get("must_change") else "owner"
        token, expires_utc = owner_sessions.issue(
            username=str(status.get("username") or username),
            credential_key_id=str(status.get("credential_key_id") or ""),
            scope=scope,
        )
        response = {
            "authenticated": scope == "owner",
            "change_required": scope == "password_change",
            "expires_utc": expires_utc,
            "credential": status,
        }
        if scope == "owner":
            response["session_token"] = token
        else:
            response["password_change_token"] = token
        return JSONResponse(response, headers={"Cache-Control": "no-store"})

    @app.post("/api/v1/auth/change-password")
    async def owner_change_password(
        body: dict[str, Any],
        owner_session: str | None = Header(default=None, alias="X-LightSpeed-Session"),
        password_change_token: str | None = Header(
            default=None,
            alias="X-LightSpeed-Password-Change",
        ),
    ):
        if credential_store is None:
            raise HTTPException(status_code=503, detail="Owner credential database is unavailable")
        token = password_change_token or owner_session or ""
        try:
            session = owner_sessions.verify(token)
        except CredentialAuthenticationFailed as exc:
            raise HTTPException(status_code=403, detail=str(exc)) from exc
        username = str(body.get("username") or "").strip()
        if username.casefold() != session.username.casefold():
            raise HTTPException(status_code=403, detail="Password change session does not match the user")
        current_password = body.get("current_password")
        new_password = body.get("new_password")
        if not isinstance(current_password, str) or not isinstance(new_password, str):
            raise HTTPException(status_code=400, detail="Current and new passwords are required")
        if len(current_password) > 1024 or len(new_password) > 1024:
            raise HTTPException(status_code=400, detail="Password input exceeds the bounded limit")
        try:
            status = credential_store.change_password(
                username,
                current_password,
                new_password,
            )
            reference = write_achilles_credential_reference(
                achilles_reference_path(username),
                status=status,
                event="password_rotation",
            )
        except CredentialAuthenticationFailed as exc:
            raise HTTPException(status_code=401, detail=str(exc)) from exc
        except CredentialError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except (CredentialUnavailable, OSError) as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        owner_sessions.revoke_username(username)
        replacement, expires_utc = owner_sessions.issue(
            username=username,
            credential_key_id=str(status.get("credential_key_id") or ""),
            scope="owner",
        )
        return JSONResponse(
            {
                "authenticated": True,
                "change_required": False,
                "session_token": replacement,
                "expires_utc": expires_utc,
                "credential": status,
                "achilles_reference": str(reference),
            },
            headers={"Cache-Control": "no-store"},
        )

    @app.post("/api/v1/auth/logout")
    async def owner_logout(
        owner_session: str | None = Header(default=None, alias="X-LightSpeed-Session"),
    ):
        if owner_session:
            owner_sessions.revoke(owner_session)
        return JSONResponse({"authenticated": False}, headers={"Cache-Control": "no-store"})

    @app.get("/api/v1/tasks")
    async def list_tasks(limit: int = 30):
        if db:
            try:
                rows = db.execute_query(
                    "SELECT id, title, description, project_id, status, priority, created_at, updated_at, metadata_json "
                    "FROM tasks ORDER BY id DESC LIMIT ?",
                    (max(1, min(int(limit), 200)),),
                )
                return JSONResponse({"tasks": rows})
            except Exception:
                pass
        queue_rows = _read_queue(shell_root, limit=limit)
        tasks = [
            {
                "id": row.get("command_id"),
                "title": row.get("title"),
                "description": row.get("instruction"),
                "status": row.get("state", "queued"),
                "priority": row.get("priority", "normal"),
                "created_at": row.get("accepted_utc"),
            }
            for row in queue_rows
        ]
        return JSONResponse({"tasks": tasks})

    @app.get("/api/v1/results")
    async def list_local_results(limit: int = 50):
        try:
            result = list_result_receipts(
                shell_root,
                limit=max(1, min(int(limit), 200)),
            )
        except ResultReceiptUnavailable as exc:
            raise HTTPException(status_code=503, detail=str(exc))
        return JSONResponse(result)

    @app.get("/api/v1/results/{result_id}")
    async def open_local_result(
        result_id: str,
        expected_sha256: str | None = None,
        owner_confirmation: str | None = Header(
            default=None,
            alias="X-LightSpeed-Owner-Confirmation",
        ),
        owner_session: str | None = Header(default=None, alias="X-LightSpeed-Session"),
    ):
        actor = _verified_owner_actor(
            owner_confirmation,
            session_token=owner_session,
            credential_store=credential_store,
            session_store=owner_sessions,
        )
        if expected_sha256 is not None and not re.fullmatch(r"[0-9a-f]{64}", expected_sha256):
            raise HTTPException(status_code=400, detail="Exact receipt revision required")
        try:
            result = open_result_receipt(
                shell_root,
                result_id=result_id,
            )
        except ResultReceiptIdRejected as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        except ResultReceiptNotFound as exc:
            raise HTTPException(status_code=404, detail=str(exc))
        except ResultReceiptUnavailable as exc:
            raise HTTPException(status_code=503, detail=str(exc))
        if expected_sha256 is not None and not hmac.compare_digest(
            result["identity"]["sha256"], expected_sha256
        ):
            raise HTTPException(status_code=409, detail="Receipt revision changed; refresh the list")
        # Same existing owner gate, checked again immediately before returning.
        if _verified_owner_actor(
            owner_confirmation, session_token=owner_session,
            credential_store=credential_store, session_store=owner_sessions,
        ) != actor:
            raise HTTPException(status_code=403, detail="Owner scope changed")
        return JSONResponse(result, headers={"Cache-Control": "no-store"})

    @app.get("/api/v1/projects")
    async def list_projects():
        registry = project_pipeline.latest_snapshot()
        if not registry.get("projects"):
            # Fresh, test and recovery shells may not yet have a supervisor
            # receipt. Populate once without queueing a synthetic change.
            registry = project_pipeline.refresh(force=True, queue_changes=False)
        projects = [
            {
                **project,
                "file_browser": project_file_access(project_pipeline, project),
            }
            for project in registry.get("projects") or []
            if isinstance(project, dict)
        ]
        return JSONResponse(
            {
                "projects": projects,
                "summary": registry.get("summary") or {},
                "duplicate_names": registry.get("duplicate_names") or [],
                "cleanup_summary": registry.get("cleanup_summary") or {},
            }
        )

    @app.get("/api/v1/projects/{project_id}/files")
    async def list_project_file_metadata(project_id: str, limit: int = 200):
        try:
            result = list_project_files(
                project_pipeline,
                project_id=_bounded(project_id, maximum=96, required=True),
                limit=max(1, min(int(limit), 500)),
            )
        except ProjectFileNotFound as exc:
            raise HTTPException(status_code=404, detail=str(exc))
        except ProjectFileUnavailable as exc:
            raise HTTPException(status_code=503, detail=str(exc))
        return JSONResponse(result)

    @app.get("/api/v1/projects/{project_id}/files/{relative_path:path}")
    async def open_project_file_result(
        project_id: str,
        relative_path: str,
        expected_metadata_revision: str | None = None,
        owner_confirmation: str | None = Header(
            default=None,
            alias="X-LightSpeed-Owner-Confirmation",
        ),
        owner_session: str | None = Header(default=None, alias="X-LightSpeed-Session"),
    ):
        actor = _verified_owner_actor(
            owner_confirmation,
            session_token=owner_session,
            credential_store=credential_store,
            session_store=owner_sessions,
        )
        try:
            result = open_project_file(
                project_pipeline,
                project_id=_bounded(project_id, maximum=96, required=True),
                relative_path=relative_path,
                expected_metadata_revision=expected_metadata_revision,
            )
        except ProjectFileNotFound as exc:
            raise HTTPException(status_code=404, detail=str(exc))
        except ProjectFileBlocked as exc:
            raise HTTPException(status_code=403, detail=str(exc))
        except ProjectFileRevisionChanged as exc:
            raise HTTPException(status_code=409, detail=str(exc))
        except ProjectFilePathRejected as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        except ProjectFileUnavailable as exc:
            raise HTTPException(status_code=503, detail=str(exc))
        if _verified_owner_actor(
            owner_confirmation, session_token=owner_session,
            credential_store=credential_store, session_store=owner_sessions,
        ) != actor:
            raise HTTPException(status_code=403, detail="Owner scope changed")
        return JSONResponse(result, headers={"Cache-Control":"no-store"})

    @app.get("/api/v1/reviews")
    async def list_reviews(limit: int = 50):
        return JSONResponse(
            {"reviews": project_pipeline.list_reviews(limit=max(1, min(int(limit), 200)))}
        )

    @app.post("/api/v1/reviews/{review_id}/decision")
    async def decide_review(
        review_id: str,
        body: dict[str, Any],
        owner_confirmation: str | None = Header(
            default=None,
            alias="X-LightSpeed-Owner-Confirmation",
        ),
        owner_session: str | None = Header(default=None, alias="X-LightSpeed-Session"),
    ):
        decision = _bounded(body.get("decision"), maximum=16, required=True).lower()
        note = _bounded(body.get("note"), maximum=1000)
        actor = _verified_owner_actor(
            owner_confirmation,
            session_token=owner_session,
            credential_store=credential_store,
            session_store=owner_sessions,
        )
        try:
            receipt = project_pipeline.decide_review(review_id, decision, note, actor=actor)
        except KeyError:
            raise HTTPException(status_code=404, detail="Review item not found")
        except ReviewDecisionConflict as exc:
            raise HTTPException(status_code=409, detail=str(exc))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        return JSONResponse({"accepted": True, "receipt": receipt})

    def require_representation_edge():
        if not representation_edge.enabled:
            raise HTTPException(
                status_code=404,
                detail="Canonical representation edge is disabled by feature flag.",
            )
        if representation_edge_error:
            raise HTTPException(status_code=503, detail=representation_edge_error)
        try:
            state = representation_edge.status()
        except RepresentationEdgeDisabled as exc:
            raise HTTPException(status_code=404, detail=str(exc))
        if not state.get("migration_applied"):
            raise HTTPException(status_code=503, detail="Representation-edge migration is unavailable.")
        return representation_edge

    @app.get("/api/v1/representation-edge/status")
    async def representation_edge_status():
        return JSONResponse(
            {
                **representation_edge.status(),
                "error": representation_edge_error,
                "drive_write_executed": False,
            }
        )

    @app.get("/api/v1/representation-graphs")
    async def list_representation_graphs():
        edge = require_representation_edge()
        return JSONResponse({"graphs": edge.list_graphs()})

    @app.get("/api/v1/representation-graphs/{object_id:path}")
    async def get_representation_graph(object_id: str):
        edge = require_representation_edge()
        try:
            graph = edge.graph(_bounded(object_id, maximum=160, required=True))
        except KeyError:
            raise HTTPException(status_code=404, detail="Canonical object candidate not found")
        return JSONResponse({"graph": graph})

    @app.get("/api/v1/representation-reviews")
    async def list_representation_reviews():
        edge = require_representation_edge()
        return JSONResponse({"reviews": edge.list_reviews()})

    @app.post("/api/v1/representation-reviews/{review_id}/decision")
    async def decide_representation_review(
        review_id: str,
        body: dict[str, Any],
        owner_confirmation: str | None = Header(
            default=None,
            alias="X-LightSpeed-Owner-Confirmation",
        ),
        owner_session: str | None = Header(default=None, alias="X-LightSpeed-Session"),
    ):
        edge = require_representation_edge()
        decision = _bounded(body.get("decision"), maximum=32, required=True)
        actor = _verified_owner_actor(
            owner_confirmation,
            session_token=owner_session,
            credential_store=credential_store,
            session_store=owner_sessions,
        )
        scope = _bounded(body.get("scope") or "identity", maximum=16, required=True)
        note = _bounded(body.get("note"), maximum=1000)
        raw_edge_ids = body.get("edge_ids") or []
        if not isinstance(raw_edge_ids, list):
            raise HTTPException(status_code=400, detail="edge_ids must be a bounded list")
        edge_ids = [_bounded(value, maximum=160, required=True) for value in raw_edge_ids[:100]]
        _, decision_path, outbox = representation_review_paths(shell_root)
        try:
            receipt = edge.record_decision(
                review_id=_bounded(review_id, maximum=96, required=True),
                decision=decision,
                actor=actor,
                owner_authenticated=True,
                scope=scope,
                note=note,
                edge_ids=edge_ids,
                decision_path=decision_path,
                local_outbox=outbox,
            )
        except KeyError:
            raise HTTPException(status_code=404, detail="Representation review not found")
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail=str(exc))
        except RepresentationValidationError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        return JSONResponse({"accepted": True, "receipt": receipt})

    @app.get("/api/v1/representation-promotions")
    async def list_representation_promotions():
        edge = require_representation_edge()
        return JSONResponse(
            {
                "promotions": edge.list_promotions(),
                "drive_write_executed": False,
                "readback_required": True,
            }
        )

    @app.post("/api/v1/projects/{project_id}/receipts")
    async def accept_project_receipt(project_id: str, body: dict[str, Any]):
        bounded_project_id = _bounded(project_id, maximum=96, required=True)
        summary = _bounded(body.get("summary"), maximum=4000, required=True)
        raw_paths = body.get("artifact_paths") or []
        if not isinstance(raw_paths, list):
            raise HTTPException(status_code=400, detail="artifact_paths must be a list")
        artifact_paths = [_bounded(value, maximum=1000) for value in raw_paths]
        try:
            artifact_manifest = stage_project_artifacts(
                project_pipeline,
                project_id=bounded_project_id,
                artifact_paths=artifact_paths,
            )
        except KeyError:
            raise HTTPException(status_code=404, detail="Registered project not found")
        except (ValueError, FileNotFoundError, FileExistsError, OSError) as exc:
            raise HTTPException(status_code=400, detail=str(exc))

        copied_paths = [
            str(item.get("destination_path"))
            for item in artifact_manifest.get("copied") or []
            if item.get("destination_path")
        ]
        review_artifacts = [str(artifact_manifest["manifest_path"]), *copied_paths]
        staging_summary = (
            f"{summary} Immutable artifact staging: "
            f"{artifact_manifest.get('copied_count', 0)} copied, "
            f"{artifact_manifest.get('skipped_count', 0)} skipped; "
            f"mode={artifact_manifest.get('drive_writeback_mode')}."
        )
        packet = project_pipeline.queue_project_work_receipt(
            project_id=bounded_project_id,
            summary=staging_summary,
            artifact_paths=review_artifacts,
        )
        return JSONResponse(
            {
                "accepted": True,
                "review": packet,
                "artifact_manifest": artifact_manifest,
            }
        )

    @app.post("/api/v1/ls-go/commands")
    async def accept_command(
        body: dict[str, Any],
        owner_session: str | None = Header(default=None, alias="X-LightSpeed-Session"),
    ):
        frontier_actor = None
        if "frontier_request" in body:
            if not owner_session:
                raise HTTPException(status_code=401, detail="Frontier intake requires an owner session")
            frontier_actor = _verified_owner_actor(
                None, session_token=owner_session,
                credential_store=credential_store, session_store=owner_sessions,
            )
        schema_version = _bounded(body.get("schema_version"), maximum=64, required=True)
        if schema_version not in COMMAND_SCHEMAS:
            raise HTTPException(status_code=400, detail="Unsupported command schema")

        try:
            command_id = _validated_command_id(
                _bounded(body.get("command_id"), maximum=96, required=True)
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        instruction = _bounded(body.get("instruction"), maximum=4000, required=True)
        title = _bounded(body.get("title") or instruction, maximum=160, required=True)
        target_floor = _bounded(body.get("target_floor"), maximum=40, required=True)
        priority = _bounded(body.get("priority") or "normal", maximum=16)
        execution_mode = _bounded(body.get("execution_mode") or "review", maximum=16)
        action_type = _bounded(body.get("action_type"), maximum=64)

        if target_floor not in ALLOWED_FLOORS:
            raise HTTPException(status_code=400, detail="Unsupported target floor")
        if priority not in ALLOWED_PRIORITIES:
            raise HTTPException(status_code=400, detail="Unsupported priority")
        if execution_mode not in ALLOWED_MODES:
            raise HTTPException(status_code=400, detail="Unsupported execution mode")
        if schema_version == COMMAND_SCHEMA and action_type not in ALLOWED_ACTIONS:
            raise HTTPException(status_code=400, detail="Typed v2 command requires a registered action_type")
        if schema_version == LEGACY_COMMAND_SCHEMA and action_type:
            raise HTTPException(status_code=400, detail="Typed actions require the v2 command schema")
        action_payload: dict[str, Any] | None = None
        frontier_request: dict[str, Any] | None = None
        if action_type == "rfs_emff_sweep":
            if target_floor != "TheConstruct":
                raise HTTPException(
                    status_code=400,
                    detail="rfs_emff_sweep must target TheConstruct",
                )
            if execution_mode != "queue":
                raise HTTPException(
                    status_code=400,
                    detail="rfs_emff_sweep requires queue execution mode",
                )
            if body.get("allow_heavy", False) is not False:
                raise HTTPException(
                    status_code=400,
                    detail="rfs_emff_sweep requires allow_heavy=false",
                )
            action_payload = _validated_rfs_emff_action_payload(body.get("action_payload"))
        elif action_type == "source_preserving_intake":
            if target_floor != "Neo" or execution_mode != "queue" or body.get("allow_heavy", False) is not False:
                raise HTTPException(status_code=400, detail="source_preserving_intake requires Neo, queue mode and allow_heavy=false")
            try:
                action_payload = validate_intake_payload(body.get("action_payload"))
            except SourceIntakeError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc
            if "frontier_request" in body:
                frontier_request = _validated_intake_frontier_request(
                    body["frontier_request"], source_sha256=action_payload["source_sha256"],
                )
        elif "action_payload" in body:
            raise HTTPException(
                status_code=400,
                detail="action_payload is only registered for rfs_emff_sweep and source_preserving_intake",
            )
        if "frontier_request" in body and frontier_request is None:
            raise HTTPException(status_code=400, detail="frontier request requires source_preserving_intake")
        if body.get("oversight_floor") != "Achilles":
            raise HTTPException(status_code=400, detail="Achilles oversight is required")
        if body.get("proof_required") is not True or body.get("public_safe") is not True:
            raise HTTPException(status_code=400, detail="Proof and public-safe gates are required")
        authority_contract = _validated_authority_contract(
            body,
            target_floor=target_floor,
            title=title,
            instruction=instruction,
            execution_mode=execution_mode,
        )

        accepted = {
            "schema_version": schema_version,
            "command_id": command_id,
            "accepted_utc": utc_now_iso(),
            "source": "LS GO",
            "title": title,
            "instruction": instruction,
            "target_floor": target_floor,
            "oversight_floor": "Achilles",
            "priority": priority,
            "execution_mode": execution_mode,
            "action_type": action_type or None,
            **({"action_payload": action_payload} if action_payload is not None else {}),
            **({"frontier_request": frontier_request} if frontier_request is not None else {}),
            **({"frontier_authenticated_actor": frontier_actor} if frontier_actor is not None else {}),
            "state": "review" if execution_mode == "review" else "queued",
            "proof_required": True,
            "public_safe": True,
            **authority_contract,
        }
        canonical_payload_sha256 = _command_payload_sha256(accepted)
        accepted["canonical_payload_sha256"] = canonical_payload_sha256

        try:
            command_index.synchronize()
            with _COMMAND_SUBMISSION_LOCK:
                result = _submit_command_transaction(
                    db,
                    command_index,
                    shell_root,
                    accepted,
                    canonical_payload_sha256,
                )
        except CommandIdentityConflict as exc:
            raise HTTPException(status_code=409, detail=str(exc))
        except (
            CommandDatabaseUnavailable,
            CommandIdentitySchemaUnavailable,
            CommandQueueIndexStale,
            CommandQueueIndexPreparing,
        ) as exc:
            raise HTTPException(status_code=503, detail=str(exc))
        if result.get("index_pending"):
            progress = result["index_pending"]
            raise HTTPException(
                status_code=503,
                detail=(
                    "bounded command identity index preparing: "
                    f"{progress['offset']}/{progress['size']} bytes"
                ),
            )
        return JSONResponse(result)

    return app


def start_server(root: Path | str, host: str = "127.0.0.1", port: int = 8765, *, app: FastAPI | None = None) -> None:
    uvicorn.run(create_app(root) if app is None else app, host=host, port=port, log_level="info")


if __name__ == "__main__":
    start_server(Path(os.environ.get("LIGHTSPEED_ROOT", Path.cwd())))
