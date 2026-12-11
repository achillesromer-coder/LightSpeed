"""CGX manufacturing compiler package.

Machine-neutral compile/schedule logic only. Physical execution remains separately gated.
"""

from .compiler import (
    compile_component,
    compile_assembly,
    find_archetype,
    find_instance,
    load_default_atlas,
    load_default_instance_population,
    validate_simulation_result,
)
from .adapter import AdapterError, emit_reference_gcode
from .invariants import (
    InvariantInputError,
    axis_force_budget,
    capacitance_density,
    evaluate_invariant,
    retention_ratio,
    resistor_squares,
    rl_winding_baseline,
    rss_uncertainty,
    sheet_path_resistance,
)
from .printstack import (
    compile_printable_catalogue,
    compile_printable_component,
    compile_printable_stack,
    load_compound_parent_decompositions,
    resolve_compound_parent_decomposition,
)
from .interfaces import (
    compile_interface_binding,
    compile_interface_graph,
    find_interface_operator,
    load_interface_operator_library,
)
from .binding import (
    create_witness_coupon_packet,
    resolve_binding_gate,
    resolve_binding_queue,
    validate_lot_passport,
    validate_tool_manifest,
)

__all__ = [
    "compile_component",
    "compile_assembly",
    "find_archetype",
    "find_instance",
    "load_default_atlas",
    "load_default_instance_population",
    "validate_simulation_result",
    "compile_printable_catalogue",
    "compile_printable_component",
    "compile_printable_stack",
    "load_compound_parent_decompositions",
    "resolve_compound_parent_decomposition",
    "compile_interface_binding",
    "compile_interface_graph",
    "find_interface_operator",
    "load_interface_operator_library",
    "AdapterError",
    "emit_reference_gcode",
    "InvariantInputError",
    "capacitance_density",
    "sheet_path_resistance",
    "resistor_squares",
    "rl_winding_baseline",
    "axis_force_budget",
    "rss_uncertainty",
    "retention_ratio",
    "evaluate_invariant",
    "resolve_binding_gate",
    "resolve_binding_queue",
    "validate_lot_passport",
    "validate_tool_manifest",
    "create_witness_coupon_packet",
    "find_volumetric_kernel",
    "load_volumetric_kernel",
    "resolve_volumetric_topology",
]
from .volumetric import (
    find_volumetric_kernel,
    load_volumetric_kernel,
    resolve_volumetric_topology,
)

# Source-bound digital review services; no native admission or physical actuation.
from .review_gate import compile_review as review_printspace_sequence, review_existing_manufacturing_ir
from .composition import compile_geometry_composition
from .exact_contact import exact_convex_contact, ContactHold
from .interface_qualification import plan_interface_witnesses
from .solid_metrics import exact_nominal_convex_metrics, measure_composite_nominal
from .tolerance_clearance import screen_static_tolerances
from .digital_service_stack import compile_digital_service_stack, verify_digital_service_stack_backwards
from .cross_domain_emulation import run_cross_domain_emulation, equation_kernel_fingerprint
__all__.extend([
    "review_printspace_sequence", "review_existing_manufacturing_ir",
    "compile_geometry_composition", "exact_convex_contact", "ContactHold",
    "plan_interface_witnesses", "exact_nominal_convex_metrics", "measure_composite_nominal",
    "screen_static_tolerances", "compile_digital_service_stack", "verify_digital_service_stack_backwards",
    "run_cross_domain_emulation", "equation_kernel_fingerprint",
])

# Existing non-actuating factory and source-addressed carrier review APIs.
from .virtual_factory import (
    load_catalogue as load_virtual_factory_catalogue,
    compile_scene as compile_virtual_factory_scene,
    reverse_scene as reverse_virtual_factory_scene,
    sweep_scenarios as sweep_virtual_factory_scenarios,
)
from .printspace_cgx import (
    build_bundle as build_printspace_cgx_bundle,
    check_bundle as verify_printspace_cgx_bundle,
    h0_handshake as printspace_cgx_h0,
    hydrate as hydrate_printspace_cgx,
    pack_lite as pack_printspace_cgx_lite,
    unpack_lite as unpack_printspace_cgx_lite,
    verify_back_down as verify_printspace_cgx_back_down,
    project_space_context as project_printspace_shared_facet,
    verify_space_context_back_down as verify_printspace_shared_facet_back_down,
)
from .printspace_host_preflight import prepare_r0_host_review, verify_r0_host_review_back_down
__all__.extend([
    "load_virtual_factory_catalogue", "compile_virtual_factory_scene",
    "reverse_virtual_factory_scene", "sweep_virtual_factory_scenarios",
    "build_printspace_cgx_bundle", "verify_printspace_cgx_bundle",
    "printspace_cgx_h0", "hydrate_printspace_cgx", "pack_printspace_cgx_lite",
    "unpack_printspace_cgx_lite", "verify_printspace_cgx_back_down",
    "project_printspace_shared_facet", "verify_printspace_shared_facet_back_down",
    "prepare_r0_host_review", "verify_r0_host_review_back_down",
])
