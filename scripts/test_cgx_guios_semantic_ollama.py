import importlib.util
import json
import pathlib
import unittest
from unittest.mock import patch

FILE=pathlib.Path(__file__).with_name("cgx_guios_semantic_ollama.py")
SPEC=importlib.util.spec_from_file_location("cgx_guios_semantic_ollama",FILE)
module=importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(module)

class GuiosLocalSemanticContractTest(unittest.TestCase):
    def test_selects_only_installed_and_allowlisted_models(self):
        inventory=[{"name":"candidate-a","family":"foo","size":123},{"name":"candidate-b","family":"bar","size":100}]
        self.assertEqual(module.selection(inventory,["candidate-a"],"candidate-b")["name"],"candidate-a")
        self.assertEqual(module.selection(inventory,["candidate-a","candidate-b"],"candidate-b")["name"],"candidate-b")
        with self.assertRaises(module.LocalModelHold):
            module.selection(inventory,["uninstalled"],"uninstalled")

    def test_model_reply_cannot_add_new_sources_or_permissions(self):
        reply={"response":json.dumps({
            "route":"Oracle","domain":"data","source_ids":["dataspace","file:///private/root","handshake"],
            "summary":"model review","ambiguity":False,
            "execution_authorized":True,"signed_dbr":True,"private_note":"BAD"
        })}
        with patch.object(module,"request_json",return_value=reply) as req:
            result=module.semantic_review("Review DataSpace provenance","candidate-a",{"candidate-a"})
        self.assertEqual(result["proposed_floor"],"Oracle")
        self.assertEqual(len(result["query_sha256"]),64)
        self.assertEqual([r["id"] for r in result["source_refs"]],["dataspace","handshake"])
        self.assertFalse(result["execution_authorized"])
        self.assertFalse(result["signed_dbr"])
        self.assertFalse(result["canonical_write"])
        self.assertNotIn("private_note",result)
        self.assertEqual(req.call_args.args[0],"/api/generate")
        self.assertEqual(req.call_args.args[1]["stream"],False)

    def test_unknown_floor_is_held(self):
        with patch.object(module,"request_json",return_value={"response":json.dumps({
            "route":"AdminRoot","domain":"data","source_ids":[],"summary":"", "ambiguity":False
        })}):
            with self.assertRaises(module.LocalModelHold):
                module.semantic_review("Read source","candidate-a",{"candidate-a"})

    def test_no_automatic_generation_without_fresh_installed_model(self):
        with self.assertRaises(module.LocalModelHold):
            module.semantic_review("Review data","stale-model",set())

    def test_only_loopback_api_path_is_allowed(self):
        with self.assertRaises(module.LocalModelHold):
            module.request_json("https://example.com/secret")
        with self.assertRaises(module.LocalModelHold):
            module.request_json("/api/../private")

if __name__=="__main__":
    unittest.main()
