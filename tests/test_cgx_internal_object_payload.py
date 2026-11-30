import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

ROOT=Path(__file__).resolve().parents[1]
SPEC=importlib.util.spec_from_file_location("object_context_under_test",ROOT/"desktop/LightSpeed_Runtime/lightspeed_runtime/cgx_object_context.py")
m=importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(m)

class InternalObjectTests(unittest.TestCase):
    def test_mesh(self):
        raw=b"v 0 0 0\nv 2 0 0\nv 0 3 0\nf 1 2 3\n"
        digest=hashlib.sha256(raw).hexdigest()
        x=m.construct_digital_mesh_object("fixture:triangle",raw,digest,units="m")
        self.assertEqual(x["geometry"]["faces"],[[0,1,2]])
        for op in x["functions"]:
            self.assertEqual(m.evaluate_digital_mesh_object(x,op),x["data"][op])
        with self.assertRaises(m.CGXObjectContextError):
            m.construct_digital_mesh_object("fixture:triangle",raw,"0"*64,units="m")
    def test_internal_read(self):
        raw=b"actual fixture data"
        digest=hashlib.sha256(raw).hexdigest()
        member="store/blobs/"+digest[:2]+"/"+digest
        index=json.dumps({"objects":[{"content_sha256":digest,"bytes":len(raw),"internal_payload":member}]}).encode()
        manifest=json.dumps({"files":[{"path":"library/content_objects.json","sha256":hashlib.sha256(index).hexdigest()}]})
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/"fixture.cgx"
            for body,valid in [(raw,True),(b"x"*len(raw),False)]:
                with zipfile.ZipFile(p,"w") as z:
                    z.writestr("library/content_objects.json",index)
                    z.writestr("cgx/manifest.json",manifest)
                    z.writestr(member,body)
                if valid:
                    self.assertEqual(m.read_internal_load_payload(p,digest),raw)
                    with self.assertRaises(m.CGXObjectContextError):
                        m.read_internal_load_payload(p,digest,max_bytes=1)
                else:
                    with self.assertRaises(m.CGXObjectContextError):
                        m.read_internal_load_payload(p,digest)
if __name__=="__main__": unittest.main()
