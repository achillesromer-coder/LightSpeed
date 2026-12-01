"""Reusable formal foundation resolver for the existing CGX component atlas."""
from fractions import Fraction
from pathlib import Path
import json
import re

ROOT = Path(__file__).resolve().parents[1]
REGISTRY = ROOT / "component_atlas" / "shared_foundation_registry.json"

def load_foundation():
    return json.loads(REGISTRY.read_text(encoding="utf-8"))

def exact_number(numerator: int, denominator: int = 1) -> dict:
    if type(numerator) is not int or type(denominator) is not int or denominator == 0:
        raise ValueError("exact integer numerator and nonzero denominator required")
    f = Fraction(numerator, denominator)
    return {"key": f"number:{f.numerator}/{f.denominator}", "numerator": str(f.numerator), "denominator": str(f.denominator)}

def resolve_foundation(key: str) -> dict:
    if not isinstance(key, str):
        raise ValueError("typed key required")
    if key.startswith("number:"):
        m = re.fullmatch(r"number:(-?(?:0|[1-9][0-9]{0,255}))/(0|[1-9][0-9]{0,255})", key)
        if m is None:
            raise ValueError("invalid rational key")
        return exact_number(int(m[1]), int(m[2]))
    doc = load_foundation()
    for section in ("elements", "units", "constants", "material_roles", "part_roles"):
        for row in doc[section]:
            if row["key"] == key:
                return dict(row)
    raise KeyError(key)

def combine_dimensions(left, right, operation="multiply"):
    if not all(isinstance(x, (list, tuple)) and len(x) == 7 and all(type(v) is int for v in x) for x in (left, right)):
        raise ValueError("seven exact integer dimension exponents required")
    if operation not in ("multiply", "divide"):
        raise ValueError("unknown operation")
    sign = 1 if operation == "multiply" else -1
    return [a + sign * b for a, b in zip(left, right)]

def assess_thread_pair(bolt, nut):
    """Check only exact nominal thread compatibility; not strength or fit acceptance."""
    fields = ("thread_system", "nominal_diameter", "pitch")
    if not isinstance(bolt, dict) or not isinstance(nut, dict):
        raise ValueError("typed part instances required")
    missing = [k for k in fields if not isinstance(bolt.get(k), str) or not bolt[k].strip() or not isinstance(nut.get(k), str) or not nut[k].strip()]
    mismatch = [k for k in fields if k not in missing and bolt[k] != nut[k]]
    return {"state": "HOLD_MISSING" if missing else "HOLD_MISMATCH" if mismatch else "NOMINAL_MATCH_ONLY", "missing": missing, "mismatch": mismatch, "physical_qualification": False, "tolerance_verified": False, "load_rating_verified": False}
