from __future__ import annotations

import os
import json
import sys
import threading
from contextlib import asynccontextmanager
from pathlib import Path


def resolve_runtime_layout(
    repo_root: Path,
    environ: dict[str, str] | None = None,
) -> tuple[Path, Path, Path]:
    source = os.environ if environ is None else environ
    configured = source.get("LIGHTSPEED_CANONICAL_ROOT")
    if configured:
        canonical_root = Path(configured)
        return canonical_root, canonical_root / "App", canonical_root / "Core"

    if (repo_root / "App").is_dir() and (repo_root / "Core").is_dir():
        return repo_root, repo_root / "App", repo_root / "Core"

    return (
        repo_root,
        repo_root / "desktop" / "Desktop_Hooks" / "LightSpeed",
        repo_root / "desktop" / "LightSpeed_Runtime",
    )


REPO_ROOT = Path(__file__).resolve().parents[1]


def configure_runtime_layout(
    repo_root: Path = REPO_ROOT,
) -> tuple[Path, Path, Path]:
    """Configure the runtime only when the bridge is actually launched.

    Keeping this work out of module import makes layout discovery safe for
    tests and tools: importing ``resolve_runtime_layout`` must not redirect the
    caller's environment or bind an installed ``lightspeed_runtime`` package.
    """
    canonical_root, desktop_root, runtime_root = resolve_runtime_layout(repo_root)
    os.environ["LIGHTSPEED_CANONICAL_ROOT"] = str(canonical_root)
    os.environ["LIGHTSPEED_RUNTIME_ROOT"] = str(runtime_root)
    os.environ["LIGHTSPEED_SHELL_ROOT"] = str(desktop_root)
    for import_root in (runtime_root, desktop_root):
        value = str(import_root)
        if value not in sys.path:
            sys.path.insert(0, value)
    return canonical_root, desktop_root, runtime_root


def host_dispatch_enabled(root: Path) -> bool:
    """Zero workers pauses new claims; malformed policy fails closed.
    Existing claimed work retains its lease; this is not a cancellation API.
    """
    try:
        policy = json.loads((root / "config" / "host_runtime_policy.json").read_text(encoding="utf-8"))
        workers = policy["runtime_limits"]["max_background_queue_workers"]
        return type(workers) is int and 1 <= workers <= 64
    except (OSError, ValueError, TypeError, KeyError):
        return False


def verify_host_services(canonical_root: Path, db, storage) -> None:
    if db is None or storage is None:
        raise RuntimeError("CGX host adapter requires canonical database and storage")
    expected = canonical_root / "Data" / "db" / "lightspeed_unified.db"
    if not expected.is_file():
        raise RuntimeError("CGX host adapter canonical database missing")
    with db.get_connection() as conn:
        paths = [dict(row)["file"] for row in conn.execute("PRAGMA database_list") if dict(row)["name"] == "main"]
    if len(paths) != 1 or not os.path.samefile(paths[0], expected):
        raise RuntimeError("CGX host adapter database identity mismatch")


def start_local_bridge(root: Path) -> None:
    """Prepare one HTTP app and one native consumer sharing the verified DB."""
    canonical_root, desktop_root, _runtime = configure_runtime_layout()
    if not os.path.samefile(root, desktop_root):
        raise RuntimeError("CGX host adapter shell identity mismatch")
    from lightspeed_runtime.ls_go_bridge import _try_get_services, create_app, start_server
    from lightspeed_runtime.ls_go_job_consumer import LSGoJobConsumer

    db, storage = _try_get_services(root)
    verify_host_services(canonical_root, db, storage)
    app = create_app(root, services=(db, storage))
    consumer = LSGoJobConsumer(root, db=db, dispatch_enabled=lambda: host_dispatch_enabled(root))
    thread = threading.Thread(
        target=consumer.run_forever,
        kwargs={"poll_seconds": 2.0},
        name="lightspeed-ls-go-job-consumer",
        daemon=True,
    )
    previous_lifespan = app.router.lifespan_context

    @asynccontextmanager
    async def host_lifespan(application):
        async with previous_lifespan(application) as state:
            thread.start()
            try:
                yield state
            finally:
                consumer.stop()
                thread.join(timeout=3.0)

    app.router.lifespan_context = host_lifespan
    try:
        start_server(root=root, app=app)
    finally:
        consumer.stop()
        if thread.ident is not None and thread.is_alive():
            thread.join(timeout=3.0)


if __name__ == "__main__":
    _canonical_root, desktop_root, _runtime_root = configure_runtime_layout()
    root = Path(os.environ.get("LIGHTSPEED_ROOT", desktop_root))
    start_local_bridge(root=root)
