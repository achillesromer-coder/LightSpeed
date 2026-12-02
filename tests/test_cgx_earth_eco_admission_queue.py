"""Source-only admission queue policy regression: no native/publish authority in queue metadata."""
from __future__ import annotations
import json
import copy
import hashlib
import re
import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
P=ROOT/'cgx/review/CGX_EARTH_ECO_ADMISSION_QUEUE_20261201.json'

def check(packet: dict) -> None:
    assert packet['schema']=='CGX-EXISTING-QUEUE-ADMISSION-PACKET/1'
    assert packet['record_date']=='2026-12-01'
    assert packet['request_state']=='PREPARED_FOR_REVIEW_QUEUE_SUBMISSION'
    assert packet['queue_submission_scope']=='REVIEW_BRANCH_TO_EXISTING_CANONICAL_QUEUE_BRANCH'
    assert packet['owner_intent']['form']=='CHAT_RECORDED_CONDITIONAL_PERMISSION_NOT_NATIVE_SIGNED_LEASE'
    assert packet['owner_intent']['intent']=='ADMISSION_ALLOWED_VIA_EXISTING_QUEUE_ONLY'
    for k in ('direct_push_to_main','direct_host_mutation','auto_mint','public_release'):
        assert packet['owner_intent'][k] is False
    assert packet['parents']['source_repo']=='achillesromer-coder/LightSpeed'
    assert packet['parents']['source_review_commit']=='d9ca91dc0db7643d3b1238e2abbea6e7a5602dab'
    assert packet['parents']['admission_queue_branch']=='ops/canonical-queue-index-20261115'
    assert packet['parents']['queue_registry']=='cgx/domain_templates/queue_registry.json'
    assert packet['parents']['review_issue']==40
    assert packet['parents']['gated_native_job_route']=='ops.queue'
    assert packet['gate_decision']=='QUEUE_INTAKE_PERMITTED_NONSIGNED_NATIVE_ADMISSION_HELD_UNTIL_RECEIPTED'
    assert packet['native_dispatch_receipt'] is None
    assert packet['signed_dbr_receipt'] is None
    for k in ('native_host_executed','body_weather_empirically_qualified','signed_dbr_seen','independent_peer_review_seen'):
        assert packet['evidence'][k] is False
    ids=set()
    assert len(packet['components'])==7
    for item in packet['components']:
        assert item['component_id'] not in ids
        ids.add(item['component_id'])
        assert re.fullmatch('[0-9a-f]{40}',item['source_git_blob_sha1'])
        assert item['source_ref'].startswith('achillesromer-coder/LightSpeed@d9ca91dc0db7643d3b1238e2abbea6e7a5602dab:')
        assert item['semantic_owner'] in {'Earth.cgx','UniSpace','Cognigrex.cgx','Eco.cgx'}
        assert item['source_kind']=='PUBLIC_SOURCE_ONLY'
        assert item['queue'] in {'intake','review'}
        assert item['stage']=='REQUESTED_FOR_QUALIFIED_ADMISSION_NOT_ADMITTED'
        assert item['requires']
        assert item['native_accepted'] is False and item['release_authorised'] is False
        assert 'content' not in item and 'private_bytes' not in item
    revised = [c for c in packet['components'] if 'source_revision_review' in c]
    expected_paths = {
        'CGX-FACET-PLANETARY-BODY': 'cgx/domain_templates/cgx_planetary_body_facet.js',
        'CGX-FACET-PLANETARY-UOS': 'cgx/domain_templates/cgx_planetary_ui.review.js',
    }
    assert len(revised) == 2 and {x['component_id'] for x in revised} == set(expected_paths)
    for item in revised:
        candidate = item['source_revision_review']
        assert candidate['schema'] == 'CGX-REVIEW-SOURCE-SUCCESSOR/1'
        assert candidate['state'] == 'HELD_PENDING_QUEUE_REQUALIFICATION'
        assert candidate['previous_git_blob_sha1'] == item['source_git_blob_sha1']
        assert candidate['previous_ref'] == item['source_ref']
        assert candidate['candidate_git_blob_sha1'] != item['source_git_blob_sha1']
        assert candidate['candidate_path'] == expected_paths[item['component_id']]
        assert candidate['candidate_test_path'] == 'tests/test_cgx_planetary_body_facet.mjs'
        for key in ('candidate_git_blob_sha1', 'candidate_test_git_blob_sha1', 'review_parent_commit'):
            assert re.fullmatch('[0-9a-f]{40}', candidate[key])
        for key in ('native_accepted', 'release_authorised', 'source_identity_equivalent', 'real_node_ci_verified'):
            assert candidate[key] is False
        assert 'source_revision_review_and_repin_before_dispatch' in item['requires']
        if item['component_id'] == 'CGX-FACET-PLANETARY-UOS':
            assert candidate['ui_browser_verified'] is False
            assert 'browser_overlay_acceptance' in item['requires']
        else:
            prior = candidate['prior_candidate']
            assert prior['review_commit'] == candidate['review_parent_commit']
            assert re.fullmatch('[0-9a-f]{40}', prior['git_blob_sha1'])
            assert re.fullmatch('[0-9a-f]{40}', prior['test_git_blob_sha1'])
            assert prior['git_blob_sha1'] != candidate['candidate_git_blob_sha1']
    assert len(packet['private_exact_artifact_refs'])==3
    for item in packet['private_exact_artifact_refs']:
        assert item['private_local_source']=='OWNER_PRIVATE'
        assert item['source_bytes_committed'] is False
        assert re.fullmatch('[0-9a-f]{64}',item['sha256'])
        assert item['bytes']>0
    assert len(packet['required_gate_sequence'])==8
    assert packet['required_gate_sequence'][3]=='T3_INDEPENDENT_ACHILLES_PEER_REVIEW'
    assert packet['required_gate_sequence'][5]=='T5_NATIVE_DBR_COLD_RECONCILIATION'
    assert {'NO_DIRECT_MAIN_OR_HOST_PUSH','NO_SELF_SIGNING_OR_SELF_ADMISSION','NO_SOURCE_BYTES_IN_PUBLIC_QUEUE','NO_ONCHAIN_MINT_FROM_QUEUE_ENTRY','NO_AUTOMATION_REENABLE'}<=set(packet['invariants'])

class QueueAdmissionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls): cls.packet=json.loads(P.read_text('utf-8'))
    def test_valid_review_packet(self):check(self.packet)
    def test_successor_byte_identity(self):
        for item in self.packet['components']:
            if 'source_revision_review' not in item:
                continue
            c = item['source_revision_review']
            for path_key, hash_key in (('candidate_path','candidate_git_blob_sha1'), ('candidate_test_path','candidate_test_git_blob_sha1')):
                data = (ROOT / c[path_key]).read_bytes().replace(b'\r\n', b'\n')
                blob = hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest()
                self.assertEqual(blob, c[hash_key])
    def test_successor_no_authority_escalation(self):
        for i, item in enumerate(self.packet['components']):
            if 'source_revision_review' not in item:
                continue
            keys = ['native_accepted','release_authorised','source_identity_equivalent','real_node_ci_verified']
            if 'ui_browser_verified' in item['source_revision_review']:
                keys.append('ui_browser_verified')
            for key in keys:
                p = copy.deepcopy(self.packet)
                p['components'][i]['source_revision_review'][key] = True
                with self.subTest(component=i,key=key), self.assertRaises(AssertionError):check(p)
    def test_queue_but_not_host(self): self.assertNotEqual(self.packet['queue_submission_scope'],'DIRECT_NATIVE_ADMISSION')
    def test_exact_source_refs(self):
        self.assertEqual(len({c['source_ref'] for c in self.packet['components']}),7)
    def test_no_private_contents(self):
        self.assertNotIn('base64',P.read_text('utf-8').lower())
    def test_fail_closed_owner_boolean_mutations(self):
        for k in ('direct_push_to_main','direct_host_mutation','auto_mint','public_release'):
            p=copy.deepcopy(self.packet);p['owner_intent'][k]=True
            with self.subTest(k=k), self.assertRaises(AssertionError):check(p)
    def test_fail_closed_promoted_state_mutations(self):
        for k in ('native_accepted','release_authorised'):
            p=copy.deepcopy(self.packet);p['components'][0][k]=True
            with self.subTest(k=k), self.assertRaises(AssertionError):check(p)
    def test_fail_closed_signed_claims(self):
        for k in ('native_dispatch_receipt','signed_dbr_receipt'):
            p=copy.deepcopy(self.packet);p[k]='unsigned-claim'
            with self.subTest(k=k), self.assertRaises(AssertionError):check(p)
    def test_fail_closed_duplicate_identity(self):
        p=copy.deepcopy(self.packet);p['components'][1]['component_id']=p['components'][0]['component_id']
        with self.assertRaises(AssertionError):check(p)
    def test_fail_closed_source_hash(self):
        p=copy.deepcopy(self.packet);p['components'][0]['source_git_blob_sha1']='notsha'
        with self.assertRaises(AssertionError):check(p)
    def test_fail_closed_hidden_native_execution(self):
        p=copy.deepcopy(self.packet);p['evidence']['native_host_executed']=True
        with self.assertRaises(AssertionError):check(p)
    def test_fail_closed_lease_skip(self):
        p=copy.deepcopy(self.packet);p['required_gate_sequence'].remove('T3_INDEPENDENT_ACHILLES_PEER_REVIEW')
        with self.assertRaises(AssertionError):check(p)
    def test_fail_closed_public_release_from_review(self):
        p=copy.deepcopy(self.packet);p['gate_decision']='PUBLIC_RELEASE_APPROVED'
        with self.assertRaises(AssertionError):check(p)
    def test_fail_closed_wrong_queue_target(self):
        p=copy.deepcopy(self.packet);p['parents']['admission_queue_branch']='main'
        with self.assertRaises(AssertionError):check(p)
if __name__=='__main__':unittest.main(verbosity=2)
