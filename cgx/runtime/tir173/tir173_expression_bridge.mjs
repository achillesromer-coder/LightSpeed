import { encodeOrdinal, decodeOrdinal, normaliseRole, SENTINEL } from './tir173_core.mjs';

export const SCHEMA = 'cgx.five-trit.expression/1';
const asCode = n => n.toString(3).padStart(5,'0');
const integer = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
const validId = id => typeof id === 'string' && /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/.test(id) && id.length <= 100;

// Symbol meaning is namespace- and revision-bound. Payloads and permissions are not encoded here.
export function encodeSymbol(kind, value) {
  if (kind === 'ordinal') return encodeOrdinal(value);
  if (kind === 'shape') return asCode(normaliseRole(value));
  if (kind === 'digit' && integer(value, 0, 9)) return asCode(value);
  if (kind === 'marker' && value === SENTINEL) return asCode(value);
  if (kind === 'control' && integer(value, 175, 177)) return asCode(value);
  throw new RangeError('UNKNOWN_OR_OUT_OF_RANGE_SYMBOL');
}
export function decodeSymbol(kind, code) {
  if (typeof code !== 'string' || !/^[012]{5}$/.test(code)) throw new RangeError('INVALID_FIVE_TRIT_CODE');
  if (kind === 'ordinal') return decodeOrdinal(code);
  const value = Number.parseInt(code, 3);
  encodeSymbol(kind, value);
  return value;
}

// Profiles are supplied by the authorised profile reader. Provider and device brand are not inputs.
// This sets a view preference, never grants access or enables external sharing.
export function resolveViewDefaults({session, profile, viewport, reducedMotion} = {}) {
  const layouts = ['compact', 'stacked'];
  const [layout, source] = layouts.includes(session) ? [session, 'session']
    : layouts.includes(profile) ? [profile, 'profile']
    : Number.isFinite(viewport) && viewport > 0 && viewport < 720 ? ['compact', 'viewport']
    : ['stacked', 'default'];
  return {layout, source, motion: reducedMotion === false ? 'standard' : 'reduced', externalSharing: 'explicit_opt_in'};
}

// A readable expression references an existing reviewed operator, not executable source text.
// The owner of the operator catalogue decides which revision and inputs are admissible.
export function describeExpression({operator, revision, inputs, source} = {}, catalogue) {
  if (!validId(operator) || !validId(revision) ||
      !Array.isArray(inputs) || inputs.length > 64 || !inputs.every(validId) || !validId(source))
    throw new TypeError('INVALID_EXPRESSION');
  const def = catalogue instanceof Map ? catalogue.get(operator) : undefined;
  if (!def || def.revision !== revision || !Array.isArray(def.inputs) ||
      def.inputs.length !== inputs.length || !validId(def.output))
    return {schema: SCHEMA, operator, revision, state:'UNRESOLVED', reason:'OPERATOR_OR_SIGNATURE_NOT_REGISTERED', executionPerformed:false};
  return {schema: SCHEMA, operator, revision, source, bindings: def.inputs.map((name, index) => ({name, ref: inputs[index]})),
    output: def.output, state:'DESCRIBED', executionPerformed:false};
}
