import selectorRegistry from "../../../plugins/source/selector_shortcalls.json";

/** Voice is a draft input, never a command or authority channel. */
export interface DraftSpeech {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: {results: ArrayLike<{isFinal: boolean; 0: {transcript: string}}>}) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}
export type DraftSpeechConstructor = new () => DraftSpeech;
export const MAX_VOICE_DRAFT = 4000;
export function appendVoiceDraft(original: string, transcript: string): string {
  const spoken = transcript.trim();
  if (!spoken || original.length >= MAX_VOICE_DRAFT) return original;
  const join = original && !/\s$/.test(original) ? " " : "";
  return (original + join + spoken).slice(0, MAX_VOICE_DRAFT);
}
export function bindVoiceDraft(input: HTMLTextAreaElement, button: HTMLButtonElement, status: HTMLElement,
  speech: DraftSpeechConstructor | undefined, secure: boolean, locale = "en-AU"): () => void {
  let active: DraftSpeech | null = null;
  if (!secure || !speech) {
    button.hidden = true;
    status.textContent = "Use your Android keyboard microphone to dictate a draft. Review before sending.";
    return () => {};
  }
  const stop = () => { const current = active; active = null; if (current) { try { current.abort(); } catch {} }
    button.textContent = "Dictate draft"; };
  const click = () => {
    if (active) { stop(); status.textContent = "Dictation stopped. Nothing was sent."; return; }
    const initial = input.value;
    let rec: DraftSpeech;
    try { rec = new speech(); } catch { status.textContent = "Dictation unavailable. Use keyboard dictation."; return; }
    active = rec;
    rec.lang = locale; rec.continuous = false; rec.interimResults = false;
    let settled = false;
    const finish = (message: string) => {
      if (active !== rec) return;
      active = null; try { rec.abort(); } catch {} button.textContent = "Dictate draft"; status.textContent = message;
    };
    rec.onresult = event => {
      if (active !== rec || settled) return;
      const words = Array.from(event.results).filter(r => r.isFinal).map(r => r[0].transcript).join(" ");
      if (!words.trim()) return;
      settled = true;
      if (input.value !== initial) { finish("Draft changed during dictation; speech was not inserted."); return; }
      input.value = appendVoiceDraft(initial, words);
      input.dispatchEvent(new Event("input", {bubbles: true}));
      finish("Voice added to draft. Check it before pressing Send to Desktop.");
    };
    rec.onerror = () => finish("Microphone or speech service unavailable. Nothing was sent.");
    rec.onend = () => finish("Dictation ended. Nothing was sent.");
    button.textContent = "Stop dictation"; status.textContent = "Listening for a draft; nothing is submitted.";
    try { rec.start(); } catch { finish("Dictation unavailable. Nothing was sent."); }
  };
  button.addEventListener("click", click);
  return () => { stop(); button.removeEventListener("click", click); };
}

/** Selectors are a conversational context, not floor identity or permission. */
export const VOICE_GREX_SELECTORS = Object.keys(selectorRegistry.selectors);
export function applyGrexDraft(original: string, selector: string): string {
  if (!VOICE_GREX_SELECTORS.includes(selector)) throw new TypeError("Unknown CGX selector");
  const draft = original.trim();
  // Preserve explicit user routing, including unfamiliar selectors for review.
  if (draft.startsWith("@")) return original;
  const prefix = "@" + selector + " ";
  if (prefix.length + draft.length > MAX_VOICE_DRAFT) throw new RangeError("Draft too long for Grex context");
  return prefix + draft;
}
export function grexDraftStatus(original: string): string {
  const explicit = original.trimStart().match(/^@([^\s/]+)/u)?.[1];
  if (!explicit) return "No explicit Grex context; existing floor suggestion applies.";
  return "Requested context: @" + explicit + ". Review this selector and the independent Desktop floor before sending.";
}

/** Explicit conversational mentions are draft context, never execution grants. */
export function conversationalGrexContext(draft: string): {selector: string | null; ambiguous: boolean} {
  const matches = Array.from(draft.matchAll(/(?:^|\s)@([a-z][a-z0-9-]*)(?=\s|\/|[.,!?;:]|$)/gi), m => m[1].toLowerCase());
  const distinct = [...new Set(matches)];
  if (distinct.length !== 1 || !VOICE_GREX_SELECTORS.includes(distinct[0])) {
    return {selector:null, ambiguous:distinct.length>0};
  }
  return {selector:distinct[0], ambiguous:false};
}
export function applyConversationalContext(draft: string, selector: string): string {
  if (!VOICE_GREX_SELECTORS.includes(selector)) throw new TypeError("Unknown CGX selector");
  const context = conversationalGrexContext(draft);
  if (context.selector || context.ambiguous || draft.trimStart().startsWith("@")) return draft;
  return applyGrexDraft(draft, selector);
}

/** External entry points request a conversation context, never object admission or execution. */
export function grexContextFromSearch(search: string): {selector: string | null; requestedState: string | null; ambiguous: boolean} {
  const params = new URLSearchParams(search);
  const selectors = params.getAll("grex");
  const states = params.getAll("cgx_state");
  const none = {selector: null, requestedState: null, ambiguous: false};
  if (!selectors.length && !states.length) return none;
  if (selectors.length !== 1 || !VOICE_GREX_SELECTORS.includes(selectors[0]) ||
      states.length > 1 || (states.length === 1 && !/^S[0-9]{1,8}$/.test(states[0]))) {
    return {...none, ambiguous: true};
  }
  return {selector: selectors[0], requestedState: states[0] ?? null, ambiguous: false};
}
