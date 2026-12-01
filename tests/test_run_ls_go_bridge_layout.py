from __future__ import annotations

import importlib.util
import os
from pathlib import Path
import subprocess
import sys


MODULE_PATH = Path(__file__).resolve().parents[1] / "tools" / "run_ls_go_bridge.py"
SPEC = importlib.util.spec_from_file_location("lightspeed_run_ls_go_bridge", MODULE_PATH)
assert SPEC is not None and SPEC.loader is not None
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)
resolve_runtime_layout = MODULE.resolve_runtime_layout


def test_import_is_side_effect_free() -> None:
    script = f"""
import importlib.util
import json
import os
import sys
path = {str(MODULE_PATH)!r}
before = {{key: os.environ.get(key) for key in (
    'LIGHTSPEED_CANONICAL_ROOT',
    'LIGHTSPEED_RUNTIME_ROOT',
    'LIGHTSPEED_SHELL_ROOT',
)}}
before_path = list(sys.path)
spec = importlib.util.spec_from_file_location('bridge_layout_probe', path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
after = {{key: os.environ.get(key) for key in before}}
print(json.dumps({{
    'environment_unchanged': before == after,
    'path_unchanged': before_path == sys.path,
    'runtime_bound': 'lightspeed_runtime' in sys.modules,
}}))
"""
    completed = subprocess.run(
        [sys.executable, "-c", script],
        check=True,
        capture_output=True,
        text=True,
        env=os.environ.copy(),
    )
    result = __import__("json").loads(completed.stdout)

    assert result == {
        "environment_unchanged": True,
        "path_unchanged": True,
        "runtime_bound": False,
    }


def test_resolve_runtime_layout_uses_source_checkout_by_default(tmp_path: Path) -> None:
    canonical, desktop, runtime = resolve_runtime_layout(tmp_path, {})

    assert canonical == tmp_path
    assert desktop == tmp_path / "desktop" / "Desktop_Hooks" / "LightSpeed"
    assert runtime == tmp_path / "desktop" / "LightSpeed_Runtime"


def test_resolve_runtime_layout_detects_installed_namespace(tmp_path: Path) -> None:
    (tmp_path / "App").mkdir()
    (tmp_path / "Core").mkdir()

    canonical, desktop, runtime = resolve_runtime_layout(tmp_path, {})

    assert canonical == tmp_path
    assert desktop == tmp_path / "App"
    assert runtime == tmp_path / "Core"


def test_resolve_runtime_layout_honours_explicit_canonical_root(tmp_path: Path) -> None:
    configured = tmp_path / "configured"

    canonical, desktop, runtime = resolve_runtime_layout(
        tmp_path,
        {"LIGHTSPEED_CANONICAL_ROOT": str(configured)},
    )

    assert canonical == configured
    assert desktop == configured / "App"
    assert runtime == configured / "Core"

def test_host_dispatch_policy_is_fail_closed_and_live(tmp_path):
    import json
    p = tmp_path / "config" / "host_runtime_policy.json"
    p.parent.mkdir()
    assert MODULE.host_dispatch_enabled(tmp_path) is False
    for value, expected in ((0, False), (1, True), (2, True), (True, False), (-1, False), ("1", False), (65, False)):
        p.write_text(json.dumps({"runtime_limits":{"max_background_queue_workers":value}}), encoding="utf-8")
        assert MODULE.host_dispatch_enabled(tmp_path) is expected
    p.write_text("{", encoding="utf-8")
    assert MODULE.host_dispatch_enabled(tmp_path) is False


def test_host_adapter_checks_physical_db_identity(tmp_path):
    import sqlite3, contextlib, pytest
    expected = tmp_path / "Data" / "db" / "lightspeed_unified.db"
    expected.parent.mkdir(parents=True)
    other = tmp_path / "wrong.db"
    class DB:
        def __init__(self, path): self.path = path
        @contextlib.contextmanager
        def get_connection(self):
            with contextlib.closing(sqlite3.connect(self.path)) as c:
                c.row_factory = sqlite3.Row
                yield c
    for f in (expected,other):
        with contextlib.closing(sqlite3.connect(f)):pass
    MODULE.verify_host_services(tmp_path, DB(expected), object())
    with pytest.raises(RuntimeError, match="identity mismatch"):
        MODULE.verify_host_services(tmp_path, DB(other), object())
    with pytest.raises(RuntimeError, match="canonical database and storage"):
        MODULE.verify_host_services(tmp_path, None, object())


def test_host_adapter_prepares_app_before_consumer_dispatch(tmp_path, monkeypatch):
    from lightspeed_runtime import ls_go_bridge, ls_go_job_consumer
    db, storage = object(), object()
    events = []
    monkeypatch.setattr(MODULE, "configure_runtime_layout", lambda: (tmp_path,tmp_path,tmp_path))
    monkeypatch.setattr(MODULE, "verify_host_services", lambda canonical,d,s: events.append(("verify",d,s)))
    monkeypatch.setattr(ls_go_bridge, "_try_get_services", lambda root:(db,storage))
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    app=FastAPI()

    @app.get("/probe")
    def probe():
        return {"ok": True}
    def build(root, services):
        assert services==(db,storage)
        events.append("app");return app
    monkeypatch.setattr(ls_go_bridge,"create_app",build)
    class Consumer:
        def __init__(self, root, *, db, dispatch_enabled):
            events.append(("consumer",db));assert callable(dispatch_enabled)
        def run_forever(self, **kw): events.append("dispatch")
        def stop(self):events.append("stop")
    monkeypatch.setattr(ls_go_job_consumer,"LSGoJobConsumer",Consumer)
    def serve(root, *, app):
        assert events==[("verify",db,storage),"app",("consumer",db)]
        with TestClient(app) as client:
            assert client.get("/probe").json()=={"ok":True}
            assert "dispatch" in events
    monkeypatch.setattr(ls_go_bridge,"start_server",serve)
    MODULE.start_local_bridge(tmp_path)
    assert "dispatch" in events and "stop" in events


def test_consumer_pauses_and_resumes_without_claiming(tmp_path, monkeypatch):
    from lightspeed_runtime import ls_go_job_consumer as m
    enabled=[False]; seen=[]
    obj=m.LSGoJobConsumer(tmp_path,db=object(),dispatch_enabled=lambda:enabled[0])
    monkeypatch.setattr(obj,"execution_pool_review",lambda:{"state":"ready_for_claim_review"})
    monkeypatch.setattr(obj,"pending_jobs",lambda **kw:seen.append("select") or [{"id":1},{"id":2}])
    def job(j):
        seen.append(j["id"]);enabled[0]=False
    monkeypatch.setattr(obj,"process_job",job)
    monkeypatch.setattr(m,"_write_json",lambda *args:None)
    assert obj.process_once()["state"]=="dispatch_paused"
    assert not seen
    enabled[0]=True
    assert obj.process_once()["state"]=="dispatch_paused"
    assert seen==["select",1]
