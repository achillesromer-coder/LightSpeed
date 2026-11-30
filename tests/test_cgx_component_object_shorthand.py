import copy,importlib.util,json,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("atlas_context",ROOT/"desktop/LightSpeed_Runtime/lightspeed_runtime/cgx_object_context.py")
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class AtlasTest(unittest.TestCase):
 def test_roundtrip_all(self):
  original=json.loads((ROOT/"cgx/component_atlas/component_geometry_atlas_v0_1.json").read_text(encoding="utf-8"))
  table=m.encode_component_atlas(original)
  self.assertEqual(len(table["objects"]),411)
  for row in original["records"]: self.assertEqual(m.resolve_component_archetype(table,row["ID"])["data"],row)
  self.assertEqual(table["metadata"],{k:v for k,v in original.items() if k not in ("headers","records")})
  bad=copy.deepcopy(table);first=next(iter(bad["objects"]));bad["objects"][first]["cells"][0]=-1
  with self.assertRaises(m.CGXObjectContextError):m.resolve_component_archetype(bad,first)
  bad=copy.deepcopy(table);bad["objects"][first]["sha256"]="0"*64
  with self.assertRaises(m.CGXObjectContextError):m.resolve_component_archetype(bad,first)
if __name__=="__main__":unittest.main()
