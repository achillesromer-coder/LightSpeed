from __future__ import annotations

import copy
import importlib.util
import json
import hashlib
from pathlib import Path
import subprocess
import sys

import pytest

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / 'tools/cgx_unispace_crossspace_review.py'
REG = ROOT / 'cgx/review/unispace_crossspace_gate_register_v0_1.json'
spec = importlib.util.spec_from_file_location('cgx_unispace_crossspace_review', SCRIPT)
assert spec and spec.loader
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


def fixture():
    return json.loads(REG.read_text(encoding='utf-8'))


def receipt(x=None, mesh=None):
    data = fixture() if x is None else x
    return m.source_review(data, m.EXPECTED_SHA256, mesh)


def mock_source_mesh():
    facets = [{'id': facet, 'state': 'SOURCE_CONTRACTS_PRESENT',
               'execution_authorized': False, 'independent_native_admission': False}
              for facet in ('file_space','data_space','social_space','print_space','intelligence_space')]
    return {'mesh': {'schema': m.MESH_SCHEMA, 'canonical_root_id': m.ROOT,
                     'state': 'SOURCE_CONTRACT_MESH_OBSERVED', 'facet_count': 5,
                     'unique_contract_count': 12, 'unique_service_count': 7,
                     'new_root_created': False, 'new_database_created': False,
                     'model_weights_modified': False,
                     'native_execution_authorized': False,
                     'mint_or_network_authorized': False,
                     'source_hydration_performed': False,
                     'facets': facets}}


def test_exact_51_source_ids_and_no_authority():
    raw = REG.read_bytes()
    assert hashlib.sha256(raw).hexdigest() == m.EXPECTED_SHA256
    r = receipt()
    assert r['state'] == 'SOURCE_REVIEW_ONLY_51_TASKS_OPEN'
    assert r['task_count'] == 51
    assert r['source_verified_printspace_open'] == 16
    assert r['proposed_crossspace_open'] == 35
    assert sum(r['group_counts'].values()) == 51
    assert r['source_mesh_observed'] is False
    for x in ('next_product_phase_authorised','native_admitted','archive_delete_authorised',
              'all_task_groups_closed','owner_acceptance_observed',
              'side_effects_performed','new_scheduler_created','new_root_created'):
        assert r[x] is False
    assert len(r['proposed_independent_review_roots']) == 8


def test_crossspace_mesh_reuses_existing_five_facet_contract_without_native_promotion():
    r = receipt(mesh=mock_source_mesh())
    assert r['source_mesh_observed'] is True
    assert r['source_contracts_present_not_native'] is True
    assert r['native_admitted'] is False
    assert r['owner_acceptance_observed'] is False
    assert r['source_heads_verified_current'] is False


def test_deterministic_receipt_and_dependency_graph():
    a, b = receipt(), receipt()
    assert a == b
    assert set(a['proposed_independent_review_roots']) == {
        'SW-01','SW-02','FS-01','DS-02','SS-01','IM-01','US-01','AR-01'}


@pytest.mark.parametrize('key', [
    'owner_acceptance','native_dbr_write','native_hydration','mint','machine_control',
    'archive_delete','new_root','new_scheduler','file_space_product_phase_active',
    'public_release',
])
def test_privilege_flag_cannot_promote_phase(key):
    x = fixture()
    x['authority'][key] = True
    with pytest.raises(m.CrossSpaceHold, match='privileged action'):
        receipt(x)


def test_mismatched_parent_and_sha_fail():
    x = fixture()
    x['canonical_root'] = 'cgx:root:second'
    with pytest.raises(m.CrossSpaceHold, match='wrong original parent'):
        receipt(x)
    y = fixture()
    y['checkpoint_sha256'] = '0'*64
    with pytest.raises(m.CrossSpaceHold, match='wrong original parent'):
        receipt(y)


def test_duplicate_or_missing_group_rejected():
    x = fixture()
    x['task_groups'][3]['id'] = x['task_groups'][2]['id']
    with pytest.raises(m.CrossSpaceHold, match='task ID'):
        receipt(x)
    x = fixture()
    x['task_groups'].pop()
    with pytest.raises(m.CrossSpaceHold, match='missing or extra'):
        receipt(x)


def test_fake_approved_and_private_field_rejected():
    x = fixture()
    x['task_groups'][0]['owner_approval_observed'] = True
    with pytest.raises(m.CrossSpaceHold, match='unproven task'):
        receipt(x)
    y = fixture()
    y['task_groups'][0]['host_secret'] = 'unsafe'
    with pytest.raises(m.CrossSpaceHold, match='task schema'):
        receipt(y)


def test_crossspace_source_candidate_not_promoted():
    x = fixture()
    x['task_groups'][16]['provenance'] = 'OPEN_SOURCE_VERIFIED'
    with pytest.raises(m.CrossSpaceHold, match='unproven task'):
        receipt(x)
    y = fixture()
    y['source_heads_are_currently_authenticated'] = True
    with pytest.raises(m.CrossSpaceHold, match='source-only authority'):
        receipt(y)


def test_cycle_and_unavailable_dependency_rejected():
    x = fixture()
    x['task_groups'][1]['proposed_dependencies'] = ['SW-03']
    with pytest.raises(m.CrossSpaceHold, match='dependency cycle'):
        receipt(x)
    y = fixture()
    y['task_groups'][0]['proposed_dependencies'] = ['NATIVE-999']
    with pytest.raises(m.CrossSpaceHold, match='dependency escapes'):
        receipt(y)


def test_unsafe_or_missing_existing_mesh_rejected():
    x = mock_source_mesh()
    x['mesh']['new_database_created'] = True
    with pytest.raises(m.CrossSpaceHold, match='effectful action'):
        receipt(mesh=x)
    x = mock_source_mesh()
    x['mesh']['facets'][0]['independent_native_admission'] = True
    with pytest.raises(m.CrossSpaceHold, match='promoted'):
        receipt(mesh=x)
    x = mock_source_mesh()
    x['mesh']['facets'].pop()
    with pytest.raises(m.CrossSpaceHold, match='identity set'):
        receipt(mesh=x)
    with pytest.raises(m.CrossSpaceHold, match='not observed'):
        receipt(mesh={'mesh':{}})


def test_untrusted_sources_cannot_change_archive_candidate_count():
    x = fixture()
    x['archive_candidates_unchanged'] = 0
    with pytest.raises(m.CrossSpaceHold, match='count changed'):
        receipt(x)


def test_cli_read_only_receipt_reproducible_without_native_actions(tmp_path):
    result = subprocess.run([sys.executable, str(SCRIPT), '--repo', str(ROOT)],
                            check=False, capture_output=True, text=True, timeout=20)
    assert result.returncode == 0, result.stderr + result.stdout
    r = json.loads(result.stdout)
    assert r == receipt()
    assert r['archive_delete_authorised'] is False
    assert r['side_effects_performed'] is False


def test_cli_drift_holds_and_writes_no_approval(tmp_path):
    folder = tmp_path/'cgx'/'review'
    folder.mkdir(parents=True)
    b = REG.read_bytes().replace(b'OPEN_REVIEW_ONLY', b'COMPLETED_NATIVE', 1)
    (folder/REG.name).write_bytes(b)
    run = subprocess.run([sys.executable,str(SCRIPT),'--repo',str(tmp_path)],
                         capture_output=True,text=True,timeout=20)
    assert run.returncode != 0
    r = json.loads(run.stdout)
    assert r['state'] == 'HOLD'
    assert r['native_admitted'] is False
    assert r['side_effects_performed'] is False


def test_current_execution_policy_does_not_rewrite_historical_review():
    contract = json.loads((ROOT / 'cgx/domain_templates/unispace_objectspace_current_contract.json').read_text(encoding='utf-8'))
    policy = contract['executionPolicy']
    historical = policy['historicalReviewCompatibility']
    assert (policy['normalRdcRemainingFloorPct'], policy['emergencyRdcRemainingFloorPct']) == (16, 15)
    assert historical['effectivePolicyRef'] == '#/executionPolicy'
    assert historical['historicalReviewRef']['normalRdcRemainingFloorPct'] == 25
    assert historical['historicalReviewRef']['emergencyRdcRemainingFloorPct'] == 24
    assert historical['preserveHistoricalBytes'] is True
    assert historical['requireFreshQuota'] is True
    assert historical['unknownQuota'] == 'HOLD'
    assert historical['normalEmergencySeparation'] is True
    assert historical['nativeEnforcementVerified'] is False


def test_science_crosswalk_cannot_promote_historical_physical_gates():
    contract = json.loads((ROOT / 'cgx/domain_templates/unispace_objectspace_current_contract.json').read_text(encoding='utf-8'))
    science = contract['crossGrex']['scientificAdmission']
    physical_ids = [row['id'] for row in fixture()['task_groups'] if row['space'] == 'PrintSpace' and row['id'].startswith('PHYS-')]
    assert science['existingRoot'] == contract['parent'] == m.ROOT
    assert science['gateRegister']['printspaceGateIds'] == physical_ids
    assert len(physical_ids) == 5
    assert science['classification']['visualPreset'] == 'VISUAL_PRESET_ONLY'
    assert science['classification']['synthetic'] != science['classification']['measurement']
    assert science['codec']['t173'] == 'CANDIDATE_REVERSIBLE_CODEC_NOT_PHYSICS_PROOF'
    assert science['codec']['t174'] == 'RESERVED_NONMINTABLE'
    assert science['sourceOccurrenceAclRequired'] is True
    assert science['gateClosureClaimed'] is False
    assert science['nativeAdmission'] is False
    assert science['physicalQualification']['meshPassIsNotMachineAuthority'] is True
    assert science['physicalQualification']['simulationPassIsNotMeasurement'] is True
    assert science['physicalQualification']['visualPresetIsNotMeteorology'] is True
    assert science['physicalQualification']['physicalActuationAuthorised'] is False
    assert all(value is False for value in contract['release'].values())


def test_executable_current_crosscheck_real_source_and_no_authority():
    r = m.validate_current_contract(ROOT, fixture())
    assert r['state'] == 'CURRENT_CONTRACT_SOURCE_CROSSCHECK_ONLY'
    assert r['current_rdc_floors'] == [16, 15]
    assert r['historical_rdc_floors'] == [25, 24]
    assert r['physical_gate_ids'] == ['PHYS-01', 'PHYS-02', 'PHYS-03', 'PHYS-04', 'PHYS-05']
    assert not r['native_admitted'] and not r['physical_actuation_authorised']
    assert not r['dispatch_performed']
    run = subprocess.run([sys.executable, str(SCRIPT), '--repo', str(ROOT),
                          '--check-current-contract'], capture_output=True, text=True, timeout=20)
    assert run.returncode == 0, run.stderr + run.stdout
    assert json.loads(run.stdout)['current_contract_crosscheck'] == r


@pytest.mark.parametrize('fault', ['quota', 'visual', 'sentinel', 'actuation', 'rights',
                                  'history_bytes', 'gate_ids', 'release', 'missing'])
def test_executable_current_crosscheck_rejects_drift(tmp_path, fault):
    rel = 'cgx/domain_templates/unispace_objectspace_current_contract.json'
    hist = 'cgx/manufacturing/printspace_product_handoff_v0_1.json'
    for name in (rel, hist, 'cgx/manufacturing/printspace_pre_dbr_archive_register_v0_1.json', str(m.REGISTRY)):
        target = tmp_path / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes((ROOT / name).read_bytes())
    path = tmp_path / rel
    contract = json.loads(path.read_bytes())
    science = contract['crossGrex']['scientificAdmission']
    if fault == 'quota':
        contract['executionPolicy']['normalRdcRemainingFloorPct'] = 15
    elif fault == 'visual':
        science['classification']['visualPreset'] = 'empirical'
    elif fault == 'sentinel':
        science['codec']['t174'] = 'MINTABLE'
    elif fault == 'actuation':
        science['physicalQualification']['physicalActuationAuthorised'] = True
    elif fault == 'rights':
        science['sourceOccurrenceAclRequired'] = False
    elif fault == 'history_bytes':
        target = tmp_path / hist
        target.write_bytes(target.read_bytes() + bytes([10]))
    elif fault == 'gate_ids':
        science['gateRegister']['printspaceGateIds'].pop()
    elif fault == 'release':
        contract['release']['nativeMint'] = True
    elif fault == 'missing':
        del contract['executionPolicy']
    path.write_text(json.dumps(contract), encoding='utf-8')
    with pytest.raises(m.CrossSpaceHold):
        m.validate_current_contract(tmp_path, fixture())
    run = subprocess.run([sys.executable, str(SCRIPT), '--repo', str(tmp_path),
                          '--check-current-contract'], capture_output=True, text=True, timeout=20)
    assert run.returncode == 2, run.stderr + run.stdout
    r = json.loads(run.stdout)
    assert r['state'] == 'HOLD'
    assert r['native_admitted'] is False and r['side_effects_performed'] is False


def test_socialspace_policy_source_boundary():
    contract = json.loads((ROOT / 'cgx/domain_templates/unispace_objectspace_current_contract.json').read_text(encoding='utf-8'))
    social = contract['crossGrex']['socialSpaceSafety']
    binding = social['sourceGateRegister']
    assert social['existingRoot'] == contract['parent'] == m.ROOT
    assert social['canonicalFacet'] == 'social_space'
    assert binding['ids'] == [r['id'] for r in fixture()['task_groups'] if r['space'] == 'SocialSpace']
    raw = (ROOT / binding['path']).read_bytes()
    assert hashlib.sha256(raw).hexdigest() == m.EXPECTED_SHA256
    assert hashlib.sha1(b'blob ' + str(len(raw)).encode() + bytes([0]) + raw).hexdigest() == binding['blob']
    assert binding['preserveHistoricalBytes'] is True
    assert set(social['gateCrosswalk']) == set(binding['ids'])
    assert all(social[k] is False for k in ('runtimeEnforcementVerified', 'nativeAdmission', 'gateClosureClaimed', 'publicRelease'))
    assert social['status'] == 'SOURCE_REVIEW_CONTRACT_NOT_RUNTIME_ENFORCEMENT'


def test_socialspace_policy_age_geo_media_and_recommendation_invariants():
    social = json.loads((ROOT / 'cgx/domain_templates/unispace_objectspace_current_contract.json').read_text(encoding='utf-8'))['crossGrex']['socialSpaceSafety']
    age, geo, media, rank, safety = (social[k] for k in ('age', 'jurisdiction', 'media', 'recommendation', 'safety'))
    assert age['auRestrictedAccountMinimum'] == 16
    assert age['under16RestrictedAccount'] == 'DENY'
    assert age['unknownEligibility'] == 'HOLD'
    assert age['age16To17'] == 'YOUTH_RESTRICTED'
    assert age['guardianCannotOverrideStatutoryMinimum'] and age['noBackdoorThroughAdapters']
    assert age['minimumDisclosure'] and age['rawEvidenceNotOnPublicLedger']
    assert age['governmentIdNotMandatory'] and age['accessibleReviewAndAppeal']
    assert geo['classification'] == 'REQUIRES_SERVICE_LEVEL_LEGAL_REVIEW'
    assert geo['unknownOrStale'] == 'HOLD_AFFECTED_ACTION'
    assert geo['preciseLocationRequired'] is False and geo['ipAloneSufficient'] is False
    assert geo['sourceRefsAreNotAuthenticatedRulePacks'] is True
    assert media['sourceRightsRequired'] and media['originalOccurrenceAcl'] and media['recipientPolicyRecheck']
    assert media['privateContentTrainingDefault'] is False
    assert rank['eligibleBeforeRanking'] and rank['youthSafetyNonOverridable']
    assert rank['defaultMode'] == 'FOLLOWING_CHRONOLOGICAL'
    assert 'disable personalization' in rank['controls'] and 'youth behavioral advertising' in rank['prohibitedObjectives']
    assert safety['blockOverridesRelationship'] and safety['aiContactPreferenceServerEnforced']
    assert safety['noAdultExplicitMaterialForMinors'] and safety['preciseLocationOffDefault']
    assert social['population']['acceptanceRequired'] and social['population']['resolveBeforeMint']
    assert social['population']['publicCrossContextId'] is False


def test_universal_library_alignment_preserves_root_and_source_boundaries():
    contract = json.loads((ROOT / 'cgx/domain_templates/unispace_objectspace_current_contract.json').read_text(encoding='utf-8'))
    lib = contract['crossGrex']['universalLibraryAlignment']
    assert lib['root'] == contract['parent'] == m.ROOT
    assert lib['existingBindings']['socialGateIds'] == [r['id'] for r in fixture()['task_groups'] if r['space'] == 'SocialSpace']
    for key in ('parentTopology', 'domains', 'toolkits'):
        assert (ROOT / lib['existingBindings'][key]).is_file()
    assert lib['existingBindings']['preserveHistoricalRegister'] is True
    assert len(lib['sources']) == 24
    assert len({s['id'] for s in lib['sources']}) == len(lib['sources'])
    assert all(s['uri'].startswith('https://') and s['qualification'] == 'DISCOVERY_REFERENCE_ONLY' for s in lib['sources'])
    assert len(set(lib['facets'])) == len(lib['facets'])
    assert {'LOAD.Lite', 'LOAD/Alexandria', 'CCC', 'PinSpace', 'SocialSpace', 'DataSpace', 'FileSpace'} <= set(lib['facets'])
    assert all(lib[key] is False for key in ('runtimeEnforcementVerified', 'sourceBodiesIngested', 'nativeAdmission'))
    assert lib['mint']['productionMint'] is False and lib['mint']['publicLaunch'] is False


def test_universal_library_alignment_privacy_claim_and_hydration_invariants():
    lib = json.loads((ROOT / 'cgx/domain_templates/unispace_objectspace_current_contract.json').read_text(encoding='utf-8'))['crossGrex']['universalLibraryAlignment']
    e, h, ip, r = (lib[k] for k in ('entityModel', 'hydration', 'ip', 'relationships'))
    assert all(e[k] is True for k in ('existenceIndependentOfMembership', 'aggregateNotPersonInventory', 'noMassPersonPreMint', 'noShadowProfiles', 'noGlobalNonUserDirectory', 'nonUserReferencePurposeBound', 'noNonUserSocialAccount', 'noNonUserRecommendationTarget', 'noUnsolicitedOutreach', 'noMinorProfiling', 'noSensitiveInference', 'noBulkIdentityLinkage', 'claimRequiresVerifiedAssociation', 'claimDoesNotConferSourceOwnership', 'claimDoesNotExposeOtherUsersPrivateRecords', 'correctionAndSuppressionWithoutAccount'))
    assert e['nonUserStatus'] == 'NO_VERIFIED_PARTICIPATION_IN_THIS_CONTEXT'
    assert lib['population']['verifiedMembershipCountSeparate'] and lib['population']['nonUserCountNotInferredBySubtraction']
    assert r['unilateralAssertionNotBilateral'] and r['noRelationshipInferenceFromCoOccurrence'] and r['noAutomaticPublicGraph']
    assert set(h['proposedMeaning']) == {'H0', 'H1', 'H2', 'H3'}
    assert all(h[k] is True for k in ('sourceOccurrenceAndRevisionBoundAcl', 'contentHashNotAuthority', 'partialHydrationDoesNotAuthorizeRemainder', 'recheckOnReadAndRedistribution', 'offlineRevocationExpiryFailClosed', 'unavailableBytesRemainFrontier', 'noTrainingByRetrieval'))
    assert ip['mintNotLegalTitle'] and ip['noAutomaticAssignmentOrLicence'] and ip['patentPublicationNotFreedomToOperate']
    assert ip['unknownRights'] == 'REFERENCE_OR_HOLD'
    assert lib['ruleSeries']['publicDoesNotMeanOpenOrLawfulToAggregate']
    assert lib['ruleSeries']['noProtectedRegistryIngest'] and lib['ruleSeries']['noAddressOrContactHarvest']
    assert lib['nationalExpansion']['qualificationBeforeAnyBodyIngest'] and lib['nationalExpansion']['neverClaimUniversalCoverage']


def test_global_library_baseline_regional_and_snapshot_boundaries():
    contract = json.loads((ROOT / 'cgx/domain_templates/unispace_objectspace_current_contract.json').read_text(encoding='utf-8'))
    lib = contract['crossGrex']['universalLibraryAlignment']
    baseline = lib['globalBaseline']
    assert baseline['baselinePolicy'] == 'GLOBAL_DISCOVERY_AU_FIRST_AUTHORISED_HYDRATION'
    owner = baseline['ownerActivation']
    assert owner['authenticatedProfileRequired'] and owner['noImpersonation']
    assert owner['initialOperationalRegion'] == 'AU' and owner['regionPreferenceNotResidenceEvidence']
    assert owner['privateProfileAndCorporateSourcesScopedSeparately']
    assert owner['unresolvedNamedFacet']['literal'] == 'Psy'
    assert owner['unresolvedNamedFacet']['noActivationUntilResolved']
    geography = baseline['geographicResolution']
    assert set(geography['auRegions']) == {'NSW','VIC','QLD','WA','SA','TAS','NT','ACT','OTHER_TERRITORIES'}
    assert geography['territoryLegalScopeResolvedSeparately']
    assert geography['statisticalClassificationNotLegalSovereignty']
    assert geography['regionalDependenciesNotGeographicallyExcluded']
    coverage = baseline['coverage']
    assert coverage['missingNotZero'] and coverage['noUserNotNoExistence']
    assert coverage['regionEnrichmentDoesNotRequireLocalUser']
    assert coverage['regionalParticipantEnrichmentConsentRequired']
    assert 'UNRESOLVED' in coverage['states'] and 'RESTRICTED' in coverage['states']
    assert len(baseline['sources']) == 18
    ids = [s['id'] for s in lib['sources']] + [s['id'] for s in baseline['sources']]
    assert len(ids) == len(set(ids)) == 42
    assert all(s['uri'].startswith('https://') and s['state'] == 'DISCOVERY_REFERENCE_ONLY' for s in baseline['sources'])
    snap = baseline['snapshot']
    assert snap['baselineReference'] == 'CC-MAIN-2026-47'
    assert snap['noWholeWebDownload'] and snap['noUniversalCopyrightLicense']
    assert snap['untrustedWebContentInert'] and snap['noPersonHarvest']
    assert snap['privateSnapshotsNotPublicSources'] and snap['noTrainingBySnapshot']
    corp = baseline['corporateCorrelation']
    assert corp['nameMatchNotEquivalence'] and corp['LEINotUniversalRegistry']
    assert corp['reportedParentNotUltimateBeneficialOwner'] and corp['unknownOwnershipNotInferred']
    assert baseline['growth']['sharedPromotionRequiresIndependentSourceRightsPrivacyReview']
    assert baseline['growth']['existingFiveCoordinatorsOnly']
    assert baseline['growth']['resourceBudgetsAndNativeGatesUnchanged']
    assert all(baseline[k] is False for k in ('sourceBodiesIngested','ownerSessionActivated','nativeAdmission','productionMint','publicRelease'))

def test_romer_walkthrough_reuses_canonical_selector_and_preserves_all_programme_boundaries():
    lib = json.loads((ROOT / 'cgx/domain_templates/romer_semantic_library.json').read_text(encoding='utf-8'))
    p = lib['programme_walkthrough_contract']
    assert p['parent'] == 'cgx:root:cognigrex'
    assert p['domain'] == 'cgx:domain:romer'
    assert p['grex'] == 'grex:romer-emassc'
    assert p['state'] == 'review-projection'
    assert all(v is False for v in p['authority'].values())
    assert set(p['facets']) == {'file_space','data_space','intelligence_space','print_space','social_space'}
    rows = p['programmes']
    keys = {r['key'] for r in rows}
    assert len(rows) == len(keys) == 31
    assert sum(r['portfolio_member'] for r in rows) == 21
    assert {'matthew','john','apostle','mark-i','mark-ii','mark-iv','watchtower','flexishield','pc01','embedded'} <= keys
    caps = json.loads((ROOT / 'plugins/packages/romer-grex/references/capabilities.json').read_text(encoding='utf-8'))
    calls = {**caps['global_shortcalls'], **caps['profile']['shortcalls']}
    for r in rows:
        assert r['gate'] == 'unverified-review-required'
        assert set(r['related']) <= keys
        assert r['sources'] and set(r['sources']) <= set(p['sources'])
        assert r['route'] == calls[r['shortcall']]
        assert r['next']
    assert {r['key'] for r in p['conflicts']} == {'mark-role','ip-custody','physical-proof','commercial-bridge'}
    assert all(r['state'] == 'open' for r in p['conflicts'])
    assert lib['m1_bridge_commercial_contract']['status'] == 'temporary-active'
