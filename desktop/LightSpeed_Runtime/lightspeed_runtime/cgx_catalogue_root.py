"""Locate one immutable installed snapshot of canonical CGX metadata.

Git checkout is the authoring source; installed Core/cgx_catalogue is the
read-only deployment snapshot, not a second mutable registry or live database.
No network or file writes occur during resolution.
"""
from __future__ import annotations

from pathlib import Path

REQUIRED = (
    "cgx/domain_templates/plugin_capability_routes.json",
    "plugins/source/selector_shortcalls.json",
)


def resolve_cgx_catalogue_root(module_file: Path) -> Path:
    module = Path(module_file).resolve()
    # Distinguish the actual repository layout from an installed runtime,
    # including the physical target of the Windows Core junction.
    installed = module.parents[1] / "cgx_catalogue"
    if (len(module.parents) >= 4 and module.parents[2].name.casefold() == "desktop"
            and module.parents[1].name.casefold() == "lightspeed_runtime"
            and module.parent.name.casefold() == "lightspeed_runtime"):
        return module.parents[3]
    # An absent deployment snapshot must fail closed at the metadata read.
    # Never search a drive root or unrelated checkout.
    return installed
