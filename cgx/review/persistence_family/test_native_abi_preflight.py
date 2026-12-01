"""Exact integrated source ABI regression; no native imports or dispatch."""
import pathlib
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from CGX_Native_ABI_Preflight import (
    BLOB_PINS, INTEGRATED_BLOB_PINS, inspect_sources, inspect_lease_structure,
)

ROOT = pathlib.Path(__file__).resolve().parents[3]

class NativeABIPreflightTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.head = subprocess.check_output(
            ['git', '-C', str(ROOT), 'rev-parse', 'HEAD'], text=True
        ).strip()

    def inspect(self, **kwargs):
        return inspect_sources(ROOT, **{
            'expected_head': self.head, 'expected_blobs': INTEGRATED_BLOB_PINS,
            **kwargs
        })

    def test_integrated_exact_source_is_review_only(self):
        result = self.inspect()
        self.assertTrue(result['source_parity'], result)
        self.assertEqual(len(result['files']), 3)
        self.assertTrue(all(v['matching'] for v in result['files'].values()))
        self.assertEqual(result['native_mint'], 'HOLD')
        self.assertEqual(result['authority'], 'HOLD')
        self.assertFalse(result['dispatch_allowed'])

    def test_historical_node_pin_does_not_qualify_integrated_source(self):
        result = self.inspect(expected_blobs=BLOB_PINS)
        self.assertFalse(result['source_parity'])
        self.assertTrue(any('node_exchange.py' in f for f in result['findings']))

    def test_wrong_checkout_revision_denied(self):
        wrong = '0' * 40 if self.head != '0' * 40 else '1' * 40
        result = self.inspect(expected_head=wrong)
        self.assertFalse(result['source_parity'])
        self.assertFalse(result['dispatch_allowed'])

    def test_missing_or_malformed_pin_set_denied(self):
        for pins in ({}, {next(iter(INTEGRATED_BLOB_PINS)): '0'*40},
                     {**INTEGRATED_BLOB_PINS, next(iter(INTEGRATED_BLOB_PINS)): 'invalid'}):
            with self.subTest(pins=pins):
                result = self.inspect(expected_blobs=pins)
                self.assertFalse(result['source_parity'])
                self.assertFalse(result['dispatch_allowed'])

    def test_tampered_checkout_bytes_denied_even_with_matching_head(self):
        with tempfile.TemporaryDirectory() as folder:
            root = pathlib.Path(folder)
            for relative in INTEGRATED_BLOB_PINS:
                target = root / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(ROOT / relative, target)
            target = root / 'desktop/LightSpeed_Runtime/lightspeed_runtime/node_exchange.py'
            target.write_bytes(target.read_bytes() + b'\n# changed bytes\n')
            with patch('CGX_Native_ABI_Preflight.subprocess.run',
                       return_value=subprocess.CompletedProcess([], 0, stdout=self.head+'\n')):
                result = inspect_sources(root, expected_head=self.head,
                                         expected_blobs=INTEGRATED_BLOB_PINS)
            self.assertFalse(result['source_parity'])
            self.assertFalse(result['dispatch_allowed'])

    def test_no_lease_never_allows_dispatch(self):
        result = inspect_lease_structure(None, subject='review-fixture',
                                         now_iso='2026-12-01T00:00:00Z')
        self.assertFalse(result['structurally_eligible_for_independent_check'])
        self.assertFalse(result['dispatch_allowed'])

if __name__ == '__main__':
    unittest.main()
