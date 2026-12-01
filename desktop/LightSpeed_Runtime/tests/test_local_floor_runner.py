from __future__ import annotations

import json
import hashlib
from pathlib import Path
import sys
import pytest

RUNTIME_ROOT = Path(__file__).resolve().parents[1]
if str(RUNTIME_ROOT) not in sys.path:
    sys.path.insert(0, str(RUNTIME_ROOT))

from lightspeed_runtime.local_floor_runner import (
    _ollama_usage_accounting,
    _canonical_loopback_endpoint,
    LocalFloorRunnerError,
    build_ollama_request,
    build_resource_preflight,
    run_floor,
    select_floor,
)


def _contract(tmp_path: Path) -> Path:
    root = tmp_path / "LightSpeed_Runtime"
    shell_root = tmp_path / "Desktop_Hooks" / "LightSpeed"
    contract = {
        "contract_id": "test_contract",
        "root": str(root),
        "shell_root": str(shell_root),
        "source_root": str(tmp_path / "To be assimilated"),
        "policy": {
            "max_concurrent_ollama_sessions": 1,
            "load_models_concurrently": False,
            "heavy_models_manual_only": True,
            "receipt_prompt_overrides": {"stream": False, "think": False, "num_predict": 512},
        },
        "ollama": {"endpoint": "http://localhost:11434"},
        "floors": [
            _floor(shell_root, "Neo", 3, "resident", "qwen3:8b", "resident_or_short_hot_path"),
            _floor(shell_root, "Oracle", 5, "staged", "deepseek-r1:8b", "on_demand_short"),
            _floor(shell_root, "TheConstruct", 8, "manual_heavy", "gemma3:27b", "manual_heavy_short"),
        ],
    }
    path = root / "exports" / "agent_home" / "local_agent_wakeup_contract.json"
    path.parent.mkdir(parents=True)
    path.write_text(json.dumps(contract), encoding="utf-8")
    return path


def _floor(shell_root: Path, name: str, order: int, mode: str, model: str, load_policy: str) -> dict[str, object]:
    floor_root = shell_root / "Z Axis" / f"Z-{order}_{name}"
    return {
        "floor": name,
        "order": order,
        "floor_root": str(floor_root),
        "packet_path": str(floor_root / "data" / "wakeup" / "floor_wakeup_packet.json"),
        "activation": {"mode": mode},
        "ollama_connection": {
            "endpoint": "http://localhost:11434",
            "model": model,
            "enabled": True,
            "load_policy": load_policy,
            "api_overrides": {"stream": True, "think": True, "num_predict": 4096},
        },
        "training_context": {
            "wake_goal": f"Wake {name}",
            "assimilation_role": f"Route {name}",
            "learning_sequence": ["read packet", "return receipt"],
            "do_not_do": ["do not recurse"],
        },
        "assimilation_draw": {"priority_paths": [{"relative_path": f"{name}.md"}]},
    }


def test_select_floor_requires_one_selector(tmp_path: Path) -> None:
    contract_path = _contract(tmp_path)
    contract = json.loads(contract_path.read_text(encoding="utf-8"))

    assert select_floor(contract, floor="neo").floor["floor"] == "Neo"
    assert select_floor(contract, order=5).floor["floor"] == "Oracle"

    try:
        select_floor(contract)
    except LocalFloorRunnerError as exc:
        assert "select exactly one floor" in str(exc)
    else:
        raise AssertionError("missing selector should fail")


def test_dry_run_writes_neo_receipt_without_http(tmp_path: Path) -> None:
    contract_path = _contract(tmp_path)

    def fail_http(_url: str, _payload: dict[str, object], _timeout: float) -> dict[str, object]:
        raise AssertionError("dry-run must not call Ollama")

    receipt = run_floor(contract_path=contract_path, floor="Neo", http_post=fail_http)

    receipt_path = Path(receipt["receipt_path"])
    assert receipt["status"] == "dry_run"
    assert receipt["dry_run"] is True
    assert receipt["request_overrides"] == {"stream": False, "think": False, "num_predict": 512, "num_ctx": 8192}
    assert "Z+2_Neo" in str(receipt_path)
    assert receipt_path.exists()


def test_floor_receipt_preserves_exact_execution_claim(tmp_path: Path) -> None:
    contract_path = _contract(tmp_path)
    claim_id = "a" * 32
    receipt = run_floor(contract_path=contract_path, floor="Neo", execution_claim_id=claim_id)
    assert receipt["execution_claim_id"] == claim_id
    assert json.loads(Path(receipt["receipt_path"]).read_text())["execution_claim_id"] == claim_id
    with pytest.raises(LocalFloorRunnerError, match="claim id is invalid"):
        run_floor(contract_path=contract_path, floor="Neo", execution_claim_id="unbound")


def test_request_overrides_force_safe_values_and_bound_num_predict(tmp_path: Path) -> None:
    contract_path = _contract(tmp_path)
    contract = json.loads(contract_path.read_text(encoding="utf-8"))
    floor = select_floor(contract, floor="Neo").floor

    request = build_ollama_request(contract, floor, num_predict=10_000)

    assert request["stream"] is False
    assert request["think"] is False
    assert request["options"]["num_predict"] == 1024


def test_manual_heavy_floor_is_blocked_without_allow_flag(tmp_path: Path) -> None:
    contract_path = _contract(tmp_path)

    def fail_http(_url: str, _payload: dict[str, object], _timeout: float) -> dict[str, object]:
        raise AssertionError("blocked heavy run must not call Ollama")

    receipt = run_floor(contract_path=contract_path, floor="TheConstruct", dry_run=False, http_post=fail_http)

    assert receipt["status"] == "blocked"
    assert "manual/heavy" in receipt["blocked_reason"]
    assert receipt["usage_accounting"]["ollama_generate_attempts"] == 0
    assert Path(receipt["receipt_path"]).exists()


def test_execute_uses_mocked_http_and_writes_floor_receipt(tmp_path: Path) -> None:
    contract_path = _contract(tmp_path)
    calls: list[tuple[str, dict[str, object], float]] = []

    def fake_http(url: str, payload: dict[str, object], timeout: float) -> dict[str, object]:
        calls.append((url, payload, timeout))
        return {"response": "{\"floor_summary\":\"ok\"}", "done": True,
                "prompt_eval_count": 17, "eval_count": 5}

    receipt = run_floor(
        contract_path=contract_path,
        floor="TheConstruct",
        dry_run=False,
        allow_heavy=True,
        receipt_target="floor",
        http_post=fake_http,
        ollama_status_probe=lambda _endpoint, _timeout: {
            "state": "available",
            "loaded_model_count": 1,
            "loaded_models": [{"name": "gemma3:27b"}],
        },
        memory_snapshot=lambda: (32 * 1024**3, 16 * 1024**3),
        lock=False,
    )

    assert receipt["status"] == "completed"
    assert len(calls) == 1
    assert calls[0][0] == "http://127.0.0.1:11434/api/generate"
    assert calls[0][1]["model"] == "gemma3:27b"
    assert f'Approved receipt route: {receipt["receipt_path"]}' in calls[0][1]["prompt"]
    assert json.dumps(receipt["receipt_path"]) in calls[0][1]["prompt"]
    assert calls[0][1]["stream"] is False
    assert calls[0][1]["think"] is False
    assert Path(receipt["receipt_path"]).exists()
    assert "TheConstruct" in str(receipt["receipt_path"])
    assert receipt["resource_preflight"]["execution_state"] == "ready"
    assert receipt["resource_preflight"]["ollama"]["loaded_model_count"] == 1
    assert receipt["usage_accounting"] == {
        "state": "MEASURED_OLLAMA_RESPONSE", "prompt_tokens": 17,
        "completion_tokens": 5, "total_tokens": 22,
        "ollama_generate_attempts": 1,
        "tool_calls": 0,
        "tool_call_scope": "model_function_tools_not_exposed_by_local_generate",
        "cost_usd": None, "budget_enforced": False,
    }


def test_ollama_usage_does_not_invent_missing_or_malformed_counters() -> None:
    for response in (None, {"done": True},
                     {"done": True, "prompt_eval_count": True, "eval_count": 5},
                     {"done": False, "prompt_eval_count": 17, "eval_count": 5}):
        usage = _ollama_usage_accounting(response)
        assert usage["state"] == "UNKNOWN"
        assert usage["total_tokens"] is None
        assert usage["ollama_generate_attempts"] == 0
        assert usage["cost_usd"] is None
        assert usage["tool_calls"] == 0
        assert usage["tool_call_scope"] == "model_function_tools_not_exposed_by_local_generate"
        assert usage["budget_enforced"] is False


@pytest.mark.parametrize(
    ("response", "expected_status", "expected_state"),
    [
        ({"response": "ok", "done": True, "prompt_eval_count": 17, "eval_count": 5},
         "completed", "within_ceiling"),
        ({"response": "ok", "done": True, "prompt_eval_count": 19, "eval_count": 5},
         "blocked", "exceeded"),
        ({"response": "ok", "done": True}, "blocked", "unmeasured"),
    ],
)
def test_total_token_postflight_blocks_unmeasured_or_excess_use(
    tmp_path: Path, response: dict[str, object], expected_status: str, expected_state: str,
) -> None:
    contract_path = _contract(tmp_path)
    receipt = run_floor(
        contract_path=contract_path, floor="Neo", dry_run=False, max_total_tokens=22,
        http_post=lambda _url, _payload, _timeout: response,
        ollama_status_probe=lambda _endpoint, _timeout: {
            "state": "available", "loaded_model_count": 1,
            "loaded_models": [{"name": "qwen3:8b"}],
        },
        memory_snapshot=lambda: (32 * 1024**3, 16 * 1024**3),
        lock=False,
    )
    assert receipt["status"] == expected_status
    assert receipt["total_token_postflight"] == {
        "ceiling": 22, "state": expected_state, "hard_generation_limit": False,
    }
    assert receipt["usage_accounting"]["budget_enforced"] is False
    assert json.loads(Path(receipt["receipt_path"]).read_text())["status"] == expected_status


def test_total_token_ceiling_rejects_invalid_values(tmp_path: Path) -> None:
    with pytest.raises(LocalFloorRunnerError, match="positive integer"):
        run_floor(contract_path=_contract(tmp_path), floor="Neo", max_total_tokens=0)


def test_prompt_byte_preflight_blocks_before_ollama(tmp_path: Path) -> None:
    contract_path = _contract(tmp_path)

    def forbidden_http(_url: str, _payload: dict[str, object], _timeout: float) -> dict[str, object]:
        raise AssertionError("oversize prompt must not reach Ollama")

    receipt = run_floor(
        contract_path=contract_path, floor="Neo", dry_run=False,
        max_prompt_utf8_bytes=100, http_post=forbidden_http, lock=False,
    )
    assert receipt["status"] == "blocked"
    assert receipt["prompt_preflight"]["state"] == "exceeded"
    assert receipt["prompt_preflight"]["utf8_bytes"] > 100
    assert receipt["usage_accounting"]["ollama_generate_attempts"] == 0


def test_excerpt_cap_retains_full_source_identity(tmp_path: Path) -> None:
    contract_path = _contract(tmp_path)
    source = tmp_path / "source.txt"
    source.write_text("Source facts remain distinct from model output. " * 30, encoding="utf-8")
    digest = hashlib.sha256(source.read_bytes()).hexdigest()
    contract = json.loads(contract_path.read_text(encoding="utf-8"))
    contract["source_context"] = [{
        "path": str(source), "sha256": digest, "max_chars": 1000,
    }]
    contract_path.write_text(json.dumps(contract), encoding="utf-8")
    receipt = run_floor(
        contract_path=contract_path, floor="Neo",
        max_source_excerpt_chars=20, max_prompt_utf8_bytes=7000,
    )
    evidence = receipt["source_evidence"][0]
    assert evidence["sha256"] == digest
    assert len(evidence["excerpt"]) == 20
    assert evidence["excerpt_sha256"] == hashlib.sha256(evidence["excerpt"].encode()).hexdigest()
    assert evidence["truncated"] is True
    assert receipt["source_excerpt_char_cap"] == 20
    assert receipt["prompt_preflight"]["state"] == "within_ceiling"


def test_lost_ollama_response_marks_server_outcome_uncertain(tmp_path: Path) -> None:
    contract_path = _contract(tmp_path)

    def lost_response(_url: str, _payload: dict[str, object], _timeout: float) -> dict[str, object]:
        raise TimeoutError("Ollama response deadline")

    receipt = run_floor(
        contract_path=contract_path, floor="Neo", dry_run=False,
        http_post=lost_response,
        ollama_status_probe=lambda _endpoint, _timeout: {
            "state": "available", "loaded_model_count": 1, "loaded_models": [],
        },
        memory_snapshot=lambda: (32 * 1024**3, 16 * 1024**3),
        lock=False,
    )
    assert receipt["status"] == "failed"
    assert receipt["server_outcome_uncertain"] is True
    assert receipt["usage_accounting"]["state"] == "UNKNOWN"
    assert json.loads(Path(receipt["receipt_path"]).read_text())["server_outcome_uncertain"] is True


def test_resource_preflight_is_bounded_and_reports_last_receipt(tmp_path: Path) -> None:
    contract_path = _contract(tmp_path)
    contract = json.loads(contract_path.read_text(encoding="utf-8"))
    ledger = Path(contract["root"]) / "logs" / "receipts" / "local_floor_runner_2026_W33.jsonl"
    ledger.parent.mkdir(parents=True)
    ledger.write_text(
        json.dumps(
            {
                "receipt_id": "prior-receipt",
                "created_at": "2026-08-15T01:00:00+00:00",
                "floor": "Neo",
                "status": "completed",
            }
        )
        + "\n",
        encoding="utf-8",
    )

    status = build_resource_preflight(
        contract,
        endpoint="http://localhost:11434",
        probe_ollama=True,
        memory_snapshot=lambda: (32 * 1024**3, 8 * 1024**3),
        ollama_status_probe=lambda endpoint, timeout: {
            "state": "available",
            "loaded_model_count": 1,
            "loaded_models": [{"name": "qwen3:8b"}],
            "endpoint": endpoint,
            "timeout": timeout,
        },
    )

    assert status["execution_state"] == "ready"
    assert status["memory"]["free_percent"] == 25.0
    assert status["thresholds"]["minimum_free_memory_bytes"] == 4 * 1024**3
    assert status["ollama"]["loaded_models"][0]["name"] == "qwen3:8b"
    assert status["last_receipt"]["receipt_id"] == "prior-receipt"


def test_20_percent_manual_ram_reserve_overrides_legacy_policy(tmp_path: Path) -> None:
    contract = json.loads(_contract(tmp_path).read_text(encoding="utf-8"))
    contract["policy"]["resource_guard"] = {
        "critical_free_memory_percent": 8.0,
        "warning_free_memory_percent": 12.0,
        "minimum_free_memory_bytes": 1024,
    }
    for free_percent in (19, 20):
        report = build_resource_preflight(
            contract, endpoint="http://localhost:11434",
            probe_ollama=False,
            memory_snapshot=lambda pct=free_percent: (100 * 1024**3, pct * 1024**3),
        )
        assert report["execution_state"] == "stop"
        assert report["memory"]["state"] == "stop"
        assert report["thresholds"]["critical_free_memory_percent"] >= 20.0
    ok = build_resource_preflight(
        contract, endpoint="http://localhost:11434", probe_ollama=False,
        memory_snapshot=lambda: (100 * 1024**3, 25 * 1024**3),
    )
    assert ok["execution_state"] == "ready"


def test_unavailable_ram_measurement_refuses_new_model_session(tmp_path: Path) -> None:
    contract = json.loads(_contract(tmp_path).read_text(encoding="utf-8"))
    def unavailable():
        raise OSError("memory telemetry unavailable")
    report = build_resource_preflight(
        contract, endpoint="http://localhost:11434", probe_ollama=True,
        memory_snapshot=unavailable,
        ollama_status_probe=lambda *_: (_ for _ in ()).throw(
            AssertionError("must not probe model under uncertain RAM")),
    )
    assert report["execution_state"] == "stop"
    assert report["memory"]["state"] == "unavailable"
    assert report["ollama"]["state"] == "not_probed"


def test_execute_stops_before_ollama_when_memory_is_critical(tmp_path: Path) -> None:
    contract_path = _contract(tmp_path)

    def fail_http(_url: str, _payload: dict[str, object], _timeout: float) -> dict[str, object]:
        raise AssertionError("resource-held run must not call Ollama generate")

    def fail_probe(_endpoint: str, _timeout: float) -> dict[str, object]:
        raise AssertionError("resource-held run must not probe Ollama")

    receipt = run_floor(
        contract_path=contract_path,
        floor="Neo",
        dry_run=False,
        http_post=fail_http,
        ollama_status_probe=fail_probe,
        memory_snapshot=lambda: (32 * 1024**3, 3 * 1024**3),
        lock=False,
    )

    assert receipt["status"] == "blocked"
    assert "resource stop threshold reached" in receipt["blocked_reason"]
    assert "below 4294967296 bytes" in receipt["blocked_reason"]
    assert receipt["resource_preflight"]["execution_state"] == "stop"
    assert receipt["resource_preflight"]["memory"]["state"] == "stop"
    assert receipt["resource_preflight"]["ollama"]["reason"] == "resource_stop"


def test_dry_run_records_memory_without_probing_ollama(tmp_path: Path) -> None:
    contract_path = _contract(tmp_path)

    def fail_probe(_endpoint: str, _timeout: float) -> dict[str, object]:
        raise AssertionError("dry-run must not probe Ollama")

    receipt = run_floor(
        contract_path=contract_path,
        floor="Neo",
        ollama_status_probe=fail_probe,
        memory_snapshot=lambda: (32 * 1024**3, 16 * 1024**3),
    )

    assert receipt["status"] == "dry_run"
    assert receipt["resource_preflight"]["memory"]["free_percent"] == 50.0
    assert receipt["resource_preflight"]["ollama"]["state"] == "not_probed"


def test_stale_exported_shell_route_is_overridden_by_agent_home_authority(tmp_path: Path) -> None:
    contract_path = _contract(tmp_path)
    contract = json.loads(contract_path.read_text(encoding="utf-8"))
    root = tmp_path / "LightSpeed" / "Core"
    stale_shell = tmp_path / "LightSpeed" / "Desktop_Hooks" / "LightSpeed"
    canonical_app = tmp_path / "LightSpeed" / "App"
    contract["root"] = str(root)
    contract["shell_root"] = str(stale_shell)
    contract_path.write_text(json.dumps(contract), encoding="utf-8")
    agent_home_path = root / "config" / "agent_home.json"
    agent_home_path.parent.mkdir(parents=True)
    agent_home_path.write_text(
        json.dumps({"environment": {"desktop_shell_root": str(canonical_app)}}),
        encoding="utf-8",
    )

    receipt = run_floor(
        contract_path=contract_path,
        floor="Neo",
        memory_snapshot=lambda: (32 * 1024**3, 16 * 1024**3),
    )

    receipt_path = Path(receipt["receipt_path"])
    assert receipt_path.is_relative_to(canonical_app)
    assert receipt_path.exists()
    assert not (stale_shell / "Z Axis" / "Z+2_Neo" / "data" / "temp_shells" / "outputs" / receipt_path.name).exists()


def test_canonical_loopback_endpoint_preserves_remote_hosts() -> None:
    assert (
        _canonical_loopback_endpoint("http://localhost:11434")
        == "http://127.0.0.1:11434"
    )
    assert (
        _canonical_loopback_endpoint("https://models.example:11434")
        == "https://models.example:11434"
    )


@pytest.mark.parametrize("endpoint", [
    "https://models.example:11434", "https://localhost:11434",
    "http://127.0.0.1:11434/other", "http://127.0.0.1:11434@models.example",
    "http://user:pass@localhost:11434", "http://127.0.0.1", "http://[::1",
])
def test_nonlocal_or_malformed_floor_endpoint_never_posts(
    tmp_path: Path, endpoint: str,
) -> None:
    contract_path = _contract(tmp_path)
    contract = json.loads(contract_path.read_text(encoding="utf-8"))
    contract["floors"][0]["ollama_connection"]["endpoint"] = endpoint
    contract_path.write_text(json.dumps(contract), encoding="utf-8")

    def forbidden_http(*_args):
        raise AssertionError("nonlocal floor endpoint must not post")

    receipt = run_floor(
        contract_path=contract_path, floor="Neo", dry_run=False,
        allow_heavy=True, http_post=forbidden_http, lock=False,
    )
    assert receipt["status"] == "blocked"
    assert "Ollama endpoint" in receipt["blocked_reason"]
    assert receipt["usage_accounting"]["ollama_generate_attempts"] == 0
    assert receipt["endpoint_policy"] == "loopback_http_only"


def test_cloud_named_floor_model_stays_blocked_with_heavy_flag(tmp_path: Path) -> None:
    contract_path = _contract(tmp_path)
    contract = json.loads(contract_path.read_text(encoding="utf-8"))
    contract["floors"][0]["ollama_connection"]["model"] = "remote-model:cloud"
    contract_path.write_text(json.dumps(contract), encoding="utf-8")

    def forbidden_http(*_args):
        raise AssertionError("cloud-named model must not post")

    receipt = run_floor(
        contract_path=contract_path, floor="Neo", dry_run=False,
        allow_heavy=True, http_post=forbidden_http, lock=False,
    )
    assert receipt["status"] == "blocked"
    assert "cloud model blocked" in receipt["blocked_reason"]
    assert receipt["usage_accounting"]["ollama_generate_attempts"] == 0

from lightspeed_runtime.local_floor_runner import (
    _receipt_timestamp,
    validate_grounded_response,
    verified_source_context,
)


def test_verified_source_context_is_hash_bound_and_detects_change(tmp_path: Path) -> None:
    source = tmp_path / "source.txt"
    source.write_text("alpha grounded evidence", encoding="utf-8")
    import hashlib
    digest = hashlib.sha256(source.read_bytes()).hexdigest()
    contract = {
        "source_context": [{"path": str(source), "sha256": digest, "start_char": 0, "max_chars": 100}],
        "policy": {"require_source_context": True},
    }
    evidence = verified_source_context(contract)
    assert evidence[0]["sha256"] == digest
    assert evidence[0]["excerpt"] == "alpha grounded evidence"
    assert evidence[0]["citation_quotes"] == ["alpha grounded evidence"]
    assert all(q in evidence[0]["excerpt"] for q in evidence[0]["citation_quotes"])
    source.write_text("changed", encoding="utf-8")
    try:
        verified_source_context(contract)
    except LocalFloorRunnerError as exc:
        assert "bound source changed" in str(exc)
    else:
        raise AssertionError("hash mismatch must fail closed")


def test_grounded_response_requires_exact_route_hash_and_quote(tmp_path: Path) -> None:
    source = {
        "path": str(tmp_path / "source.txt"),
        "sha256": "a" * 64,
        "excerpt": "LightSpeed proof token ALPHA-427.",
    }
    route = str(tmp_path / "receipt.json")
    payload = {
        "floor_summary": "The proof token is ALPHA-427.",
        "safe_artifact_route": route,
        "blocker": None,
        "citations": [{"path": source["path"], "sha256": source["sha256"], "quote": "proof token ALPHA-427"}],
    }
    response = {"response": json.dumps(payload), "done": True}
    assert validate_grounded_response(response, route, [source]) == []

    payload["safe_artifact_route"] = str(tmp_path / "wrong.json")
    payload["citations"][0]["quote"] = "invented quote"
    errors = validate_grounded_response({"response": json.dumps(payload), "done": True}, route, [source])
    assert "safe_artifact_route does not match the approved route" in errors
    assert "citation is not present in the hash-bound excerpt" in errors


def test_strict_request_schema_and_receipt_ids_are_bounded(tmp_path: Path) -> None:
    contract_path = _contract(tmp_path)
    contract = json.loads(contract_path.read_text(encoding="utf-8"))
    contract["policy"]["strict_response_contract"] = True
    floor = select_floor(contract, floor="Neo").floor
    request = build_ollama_request(contract, floor, source_evidence=[])
    assert request["format"]["type"] == "object"
    assert "citations" in request["format"]["required"]
    assert _receipt_timestamp() != _receipt_timestamp()


def test_grounded_request_keeps_context_and_source_identities_bound(tmp_path: Path) -> None:
    contract = json.loads(_contract(tmp_path).read_text(encoding="utf-8"))
    contract["policy"]["strict_response_contract"] = True
    floor = select_floor(contract, floor="Neo").floor
    sources = [
        {"path": str(tmp_path / "parent.json"), "sha256": "a" * 64, "excerpt": "parent promoted"},
        {"path": str(tmp_path / "child.json"), "sha256": "b" * 64, "excerpt": "persistence open"},
    ]
    request = build_ollama_request(contract, floor, source_evidence=sources)
    assert request["options"]["num_ctx"] == 8192
    props = request["format"]["properties"]
    from lightspeed_runtime.local_floor_runner import resolve_receipt_path
    route = str(resolve_receipt_path(contract, floor))
    assert route in request["prompt"]
    assert props["safe_artifact_route"] == {"type": "string"}
    assert props["citations"]["minItems"] == 1
    assert props["citations"]["items"]["properties"]["path"] == {"type": "string"}
    # No model grammar should encode exact Windows paths or source text.
    constrained_schema = json.dumps(request["format"])
    assert "anyOf" not in constrained_schema
    assert "enum" not in constrained_schema
    assert route not in constrained_schema
    assert all(src["path"] not in constrained_schema for src in sources)
    assert all(src["excerpt"] not in constrained_schema for src in sources)
    # Constrained generation does not replace the independent citation check.
    swapped = {"floor_summary": "review", "safe_artifact_route": route, "blocker": None,
               "citations": [{"path": sources[0]["path"], "sha256": sources[1]["sha256"],
                              "quote": sources[0]["excerpt"]}]}
    assert validate_grounded_response({"response": json.dumps(swapped), "done": True}, route, sources)
    contract["policy"]["receipt_prompt_overrides"] = {"num_ctx": 999999}
    assert build_ollama_request(contract, floor, source_evidence=sources)["options"]["num_ctx"] == 8192


def test_ollama_0129_schema_does_not_embed_windows_escaped_source_literals(tmp_path: Path) -> None:
    from lightspeed_runtime.local_floor_runner import resolve_receipt_path
    contract = json.loads(_contract(tmp_path).read_text(encoding="utf-8"))
    contract["policy"]["strict_response_contract"] = True
    floor = select_floor(contract, floor="Neo").floor
    sample = {"path": r"C:\\LightSpeed\\Original Archive\\source.json",
              "sha256": "f" * 64,
              "excerpt": 'Original quote: "a \\"dangerous\\" JSON token" 🧩'}
    request = build_ollama_request(contract, floor, source_evidence=[sample])
    schema = json.dumps(request["format"], ensure_ascii=False)
    assert sample["path"] not in schema
    assert sample["excerpt"] not in schema
    assert "enum" not in schema and "anyOf" not in schema
    assert json.dumps(sample["path"], ensure_ascii=False) in request["prompt"]
    route = str(resolve_receipt_path(contract, floor))
    valid = {"floor_summary": "source only", "safe_artifact_route": route,
             "blocker": None, "citations": [dict(path=sample["path"],
             sha256=sample["sha256"], quote=sample["excerpt"])]}
    assert validate_grounded_response({"response": json.dumps(valid),
                                       "done": True}, route, [sample]) == []
    valid["citations"][0]["sha256"] = "e" * 64
    assert "citation is not present in the hash-bound excerpt" in (
        validate_grounded_response({"response": json.dumps(valid),
                                    "done": True}, route, [sample]))


def test_quote_selection_exposes_status_beyond_header_and_preserves_literals() -> None:
    from lightspeed_runtime.local_floor_runner import _citation_quote_candidates
    excerpt = '{\r\n  "schema": "review/v1",\r\n  "status": "DURABLE_PERSISTENCE_OPEN",\r\n  "note": "a \\\"quoted\\\" value"\r\n}'
    options = _citation_quote_candidates(excerpt)
    assert '"status": "DURABLE_PERSISTENCE_OPEN",' in options
    assert any('quoted' in option for option in options)
    assert all(option in excerpt for option in options)
    assert len(_citation_quote_candidates('\n'.join(f'evidence passage {i}' for i in range(100)))) == 64


def test_host_cpu_preflight_fails_closed_above_eighty_percent(tmp_path: Path) -> None:
    path=_contract(tmp_path)
    obj=json.loads(path.read_text(encoding="utf-8"))
    obj["policy"]["resource_guard"]={"max_host_cpu_percent":80}
    path.write_text(json.dumps(obj),encoding="utf-8")

    def forbidden_http(*args):
        raise AssertionError("host CPU guard cannot start Ollama at >80%")

    receipt=run_floor(
        contract_path=path,floor="Neo",dry_run=False,
        cpu_snapshot=lambda:81.5,
        memory_snapshot=lambda:(32*1024**3,16*1024**3),
        http_post=forbidden_http,lock=False)
    guard=receipt["resource_preflight"]
    assert receipt["status"]=="blocked"
    assert guard["execution_state"]=="stop"
    assert guard["cpu"]["state"]=="stop"
    assert guard["cpu"]["max_host_cpu_percent"]==80
    assert guard["cpu"]["is_continuous_process_cpu_hard_cap"] is False
    assert "host CPU 81.50%" in receipt["blocked_reason"]


def test_host_cpu_probe_unavailable_blocks_new_ollama_session(tmp_path: Path) -> None:
    path=_contract(tmp_path)
    obj=json.loads(path.read_text(encoding="utf-8"))
    obj["policy"]["resource_guard"]={"max_host_cpu_percent":80}
    path.write_text(json.dumps(obj),encoding="utf-8")

    def cpu_missing():
        raise OSError("no psutil sampler")

    def forbidden_http(*args):
        raise AssertionError("unmeasured host CPU cannot start a new session")

    result=run_floor(contract_path=path,floor="Neo",dry_run=False,
                     cpu_snapshot=cpu_missing,memory_snapshot=lambda:(32*1024**3,16*1024**3),
                     http_post=forbidden_http,lock=False)
    assert result["status"]=="blocked"
    assert result["resource_preflight"]["cpu"]["state"]=="unavailable"
    assert "host CPU measurement unavailable" in result["blocked_reason"]


def test_cpu_preflight_below_ceiling_allows_existing_bounded_floor(tmp_path: Path) -> None:
    path=_contract(tmp_path)
    obj=json.loads(path.read_text(encoding="utf-8"))
    obj["policy"]["resource_guard"]={"max_host_cpu_percent":80}
    path.write_text(json.dumps(obj),encoding="utf-8")
    called=[]
    def fake_http(*args):
        called.append(1)
        return {"response":"ok","done":True}
    result=run_floor(contract_path=path,floor="Neo",dry_run=False,
                     cpu_snapshot=lambda:58.1,memory_snapshot=lambda:(32*1024**3,16*1024**3),
                     ollama_status_probe=lambda *args:{"state":"available","loaded_model_count":0,
                                                       "loaded_models":[]},
                     http_post=fake_http,lock=False)
    assert result["status"]=="completed"
    assert called==[1]
    assert result["resource_preflight"]["cpu"]["state"]=="ready"
    assert result["resource_preflight"]["cpu"]["observed_percent"]==58.1


def test_invalid_cpu_policy_cannot_grant_more_than_80_percent(tmp_path: Path) -> None:
    path=_contract(tmp_path)
    obj=json.loads(path.read_text(encoding="utf-8"))
    obj["policy"]["resource_guard"]={"max_host_cpu_percent":95}
    path.write_text(json.dumps(obj),encoding="utf-8")
    def forbidden_http(*args):
        raise AssertionError("CPU >80% policy must fail closed")
    result=run_floor(contract_path=path,floor="Neo",dry_run=False,
                     memory_snapshot=lambda:(32*1024**3,16*1024**3),
                     http_post=forbidden_http,lock=False)
    assert result["status"]=="blocked"
    assert result["resource_preflight"]["cpu"]["state"]=="invalid_policy"

@pytest.mark.parametrize(("status", "expected_exit"), [
    ("completed", 0), ("dry_run", 0),
    ("failed", 1), ("blocked", 1), ("unknown", 1),
])
def test_cli_returns_nonzero_when_receipt_reports_failed_inference(
        monkeypatch, capsys, status, expected_exit):
    from lightspeed_runtime import local_floor_runner as runtime
    monkeypatch.setattr(runtime, "run_floor", lambda **_args: {
        "status": status, "receipt_path": "/review/owned-receipt.json",
    })
    result = runtime.main(["--floor", "Neo"])
    assert result == expected_exit
    output = json.loads(capsys.readouterr().out)
    assert output["status"] == status

def test_ollama_http_500_preserves_failed_uncertain_receipt_and_single_attempt(tmp_path: Path) -> None:
    """Source-only regression for the Neo floor's observed HTTP 500; no host call."""
    from urllib.error import HTTPError

    contract_path = _contract(tmp_path)
    attempts = []

    def rejected(url, payload, timeout):
        attempts.append((url, payload.get("model")))
        raise HTTPError(url, 500, "Internal Server Error", {}, None)

    receipt = run_floor(
        contract_path=contract_path, floor="Neo", dry_run=False,
        http_post=rejected,
        ollama_status_probe=lambda _endpoint, _timeout: {
            "state": "available", "loaded_model_count": 1, "loaded_models": [],
        },
        memory_snapshot=lambda: (32 * 1024**3, 16 * 1024**3),
        lock=False,
    )
    assert len(attempts) == 1  # No automatic retry of an uncertain server outcome.
    assert attempts[0][0].endswith("/api/generate")
    assert receipt["status"] == "failed"
    assert receipt["server_outcome_uncertain"] is True
    assert receipt["usage_accounting"]["state"] == "UNKNOWN"
    assert receipt["usage_accounting"]["ollama_generate_attempts"] == 1
    assert "500" in receipt["error"]
    persisted = json.loads(Path(receipt["receipt_path"]).read_text(encoding="utf-8"))
    assert persisted["status"] == "failed"
    assert persisted["server_outcome_uncertain"] is True
    assert persisted["usage_accounting"]["ollama_generate_attempts"] == 1


def test_local_floor_lock_normal_cleanup_preserves_generation(tmp_path: Path) -> None:
    from lightspeed_runtime.local_floor_runner import SingleSessionLock
    path = tmp_path / "single-session.lock"
    with SingleSessionLock(path):
        payload = json.loads(path.read_text(encoding="utf-8"))
        assert payload["pid"] > 0
        assert len(payload["generation"]) == 32
    assert not path.exists()


def test_local_floor_lock_generation_change_denies_cleanup(tmp_path: Path) -> None:
    from lightspeed_runtime.local_floor_runner import SingleSessionLock
    path = tmp_path / "single-session.lock"
    with pytest.raises(LocalFloorRunnerError, match="generation changed"):
        with SingleSessionLock(path):
            payload = json.loads(path.read_text(encoding="utf-8"))
            payload["generation"] = "f" * 32 if payload["generation"] != "f" * 32 else "e" * 32
            path.write_text(json.dumps(payload), encoding="utf-8")
    assert path.exists()


def test_local_floor_lock_replaced_inode_denies_cleanup(tmp_path: Path) -> None:
    from lightspeed_runtime.local_floor_runner import SingleSessionLock
    path = tmp_path / "single-session.lock"
    with pytest.raises(LocalFloorRunnerError, match="identity changed"):
        with SingleSessionLock(path):
            original_inode = path.stat().st_ino
            replacement = tmp_path / "replacement.lock"
            replacement.write_bytes(path.read_bytes())
            try:
                replacement.replace(path)
            except PermissionError:
                pytest.skip("host forbids replacing an open lock; Windows negative requires host-specific fixture")
            if path.stat().st_ino == original_inode:
                pytest.skip("filesystem did not expose replacement inode change")
    assert path.exists()


@pytest.mark.parametrize("explicit", [None, 512])
def test_adaptive_budget_expands_only_unclaimed_default(tmp_path, explicit):
    calls = []
    def post(_url, payload, _timeout):
        cap = payload["options"]["num_predict"]
        calls.append(cap)
        return {"response": "ok", "done": True, "done_reason": "length" if len(calls) == 1 else "stop",
                "prompt_eval_count": 20, "eval_count": cap if len(calls) == 1 else 100}
    result = run_floor(contract_path=_contract(tmp_path), floor="Neo", dry_run=False,
                       num_predict=explicit, http_post=post, lock=False,
                       memory_snapshot=lambda: (32*1024**3, 16*1024**3),
                       cpu_snapshot=lambda: 10.0,
                       ollama_status_probe=lambda *args: {"state": "available", "loaded_model_count": 0, "loaded_models": []})
    assert calls == ([512, 1024] if explicit is None else [512])
    if explicit is None:
        assert result["usage_accounting"]["ollama_generate_attempts"] == 2
        assert result["usage_accounting"]["total_tokens"] == 652



def test_common_inference_session_mutual_exclusion_and_revocation(tmp_path):
    from lightspeed_runtime.local_floor_runner import CommonInferenceSession
    path=tmp_path/"common.lock"
    state={"auth":True,"ready":True}
    def make():
        return CommonInferenceSession(path,task_id="review-001a",scope_revision="r1",
            authorise=lambda *a:state["auth"],resources_ready=lambda:state["ready"])
    with make() as a:
        a.check_before_request()
        with pytest.raises(LocalFloorRunnerError):
            with make():pass
        state["auth"]=False
        with pytest.raises(LocalFloorRunnerError):a.check_before_request()
    assert not path.exists()
    with pytest.raises(LocalFloorRunnerError):
        with make():pass
    state["auth"]=True;state["ready"]=False
    with pytest.raises(LocalFloorRunnerError):
        with make():pass
    assert not path.exists()



def test_common_uncertain_outcome_retains_existing_lock(tmp_path):
    from lightspeed_runtime.local_floor_runner import CommonInferenceSession
    path=tmp_path/"common.lock"
    def make():
        return CommonInferenceSession(path,task_id="review-001a",scope_revision="fixture",
            authorise=lambda *a:True,resources_ready=lambda:True)
    with make() as gate:
        gate.fence_uncertain()
        with pytest.raises(LocalFloorRunnerError):gate.check_before_request()
    marker=json.loads(path.read_text(encoding="utf-8"))
    assert marker["state"]=="RECOVERY_HOLD_SERVER_OUTCOME_UNCERTAIN"
    assert marker["server_cancellation_verified"] is False
    with pytest.raises(LocalFloorRunnerError):
        with make():pass
    assert json.loads(path.read_text(encoding="utf-8"))==marker

def test_claimed_compact_context_keeps_bound_text_and_constraints(tmp_path: Path) -> None:
    contract_path = _contract(tmp_path)
    contract = json.loads(contract_path.read_text(encoding="utf-8"))
    source = tmp_path / "bound.txt"
    source.write_text("Exact source fact with distinctive text.\n" * 40, encoding="utf-8")
    digest = hashlib.sha256(source.read_bytes()).hexdigest()
    contract["source_context"] = [{"path": str(source), "sha256": digest, "max_chars": 600}]
    contract["workflow_handoffs"] = [{"proposal": "OPTIONAL-HANDOFF-" * 100}]
    floor = next(row for row in contract["floors"] if row["floor"] == "Neo")
    floor["training_context"]["do_not_do"] = ["RETAIN-MANDATORY-CONSTRAINT"]
    floor["training_context"]["learning_sequence"] = ["RETAIN-MANDATORY-LEARNING"]
    contract_path.write_text(json.dumps(contract), encoding="utf-8")
    receipt = run_floor(contract_path=contract_path, floor="Neo", dry_run=True,
        execution_claim_id="1"*32, num_predict=1024, max_total_tokens=2048,
        max_prompt_utf8_bytes=7000, max_source_excerpt_chars=600)
    plan = receipt["context_hydration"]
    assert plan["mode"] == "claimed_compact"
    assert plan["estimate_is_hard_token_limit"] is False
    assert plan["source_binding_count"] == 1
    evidence = receipt["source_evidence"]
    req = build_ollama_request(contract, floor, num_predict=1024, source_evidence=evidence, compact_context=True)
    prompt = req["prompt"]
    assert "OPTIONAL-HANDOFF" not in prompt
    assert "RETAIN-MANDATORY-CONSTRAINT" in prompt and "RETAIN-MANDATORY-LEARNING" in prompt
    assert digest in prompt and json.dumps(str(source)) in prompt
    assert evidence[0]["sha256"] == digest
    assert evidence[0]["excerpt"] in source.read_bytes().decode("utf-8-sig")
    assert json.dumps(evidence[0]["excerpt"], ensure_ascii=False) in prompt
    assert receipt["workflow_handoffs"] == contract["workflow_handoffs"]
    assert receipt["request_overrides"]["num_predict"] == 1024
    assert receipt["prompt_preflight"]["ceiling"] == 7000
    assert receipt["prompt_sha256"] == hashlib.sha256(prompt.encode()).hexdigest()
    assert len(prompt.encode()) < len(build_ollama_request(contract,floor,source_evidence=evidence)["prompt"].encode())


def test_claimed_compact_never_truncates_policy(tmp_path: Path) -> None:
    contract_path = _contract(tmp_path)
    contract = json.loads(contract_path.read_text(encoding="utf-8"))
    floor = next(row for row in contract["floors"] if row["floor"] == "Neo")
    floor["training_context"]["do_not_do"] = ["MANDATORY-" * 1000]
    contract_path.write_text(json.dumps(contract), encoding="utf-8")
    def forbidden(*_):
        raise AssertionError("mandatory policy cannot be truncated to force dispatch")
    receipt = run_floor(contract_path=contract_path, floor="Neo", dry_run=False,
        execution_claim_id="2"*32, num_predict=1024, max_total_tokens=2048,
        max_prompt_utf8_bytes=7000, max_source_excerpt_chars=600,
        http_post=forbidden, lock=False)
    assert receipt["status"] == "blocked"
    assert receipt["usage_accounting"]["ollama_generate_attempts"] == 0
    assert receipt["context_hydration"]["target_met"] is False
