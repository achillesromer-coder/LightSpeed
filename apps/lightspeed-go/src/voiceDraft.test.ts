import { describe, it, expect } from "vitest";
import { appendVoiceDraft, bindVoiceDraft, applyGrexDraft, grexDraftStatus, VOICE_GREX_SELECTORS, grexContextFromSearch, conversationalGrexContext, applyConversationalContext, type DraftSpeech } from "./voiceDraft";
class FakeSpeech implements DraftSpeech {
  static last: FakeSpeech;
  lang=""; continuous=false; interimResults=false;
  onresult: DraftSpeech["onresult"]=null;
  onerror: DraftSpeech["onerror"]=null;
  onend: DraftSpeech["onend"]=null;
  aborted=false;
  constructor(){ FakeSpeech.last=this; }
  start(){}
  abort(){this.aborted=true;}
}
function fixture(secure=true){
  let clicks: (()=>void) | undefined;
  let events=0;
  const input={value:"Existing",dispatchEvent:()=>{events++;return true;}};
  const button={hidden:false,textContent:"Dictate draft",addEventListener:(_name:string,f:()=>void)=>{clicks=f;},removeEventListener:()=>{clicks=undefined;}};
  const status={textContent:""};
  const dispose=bindVoiceDraft(input as unknown as HTMLTextAreaElement,button as unknown as HTMLButtonElement,status as unknown as HTMLElement,FakeSpeech,secure);
  return {input,button,status,dispose,click:()=>clicks?.(),events:()=>events};
}
describe("voice draft",()=>{
  it("preserves text and bounds length",()=>{expect(appendVoiceDraft("Existing"," words ")).toBe("Existing words");expect(appendVoiceDraft("x".repeat(3999),"more").length).toBe(4000);});
  it("edits draft only on final speech",()=>{const f=fixture();f.click();const r=FakeSpeech.last;r.onresult?.({results:[{isFinal:false,0:{transcript:"interim"}}]});expect(f.input.value).toBe("Existing");r.onresult?.({results:[{isFinal:true,0:{transcript:"spoken"}}]});expect(f.input.value).toBe("Existing spoken");expect(f.events()).toBe(1);expect(f.status.textContent).toContain("before pressing Send");});
  it("does not overwrite edits or accept stale events",()=>{const f=fixture();f.click();const r=FakeSpeech.last;f.input.value="Manual edit";r.onresult?.({results:[{isFinal:true,0:{transcript:"spoken"}}]});expect(f.input.value).toBe("Manual edit");expect(f.events()).toBe(0);f.click();const second=FakeSpeech.last;f.click();expect(second.aborted).toBe(true);second.onresult?.({results:[{isFinal:true,0:{transcript:"late"}}]});expect(f.input.value).toBe("Manual edit");});
  it("falls back when insecure",()=>{const f=fixture(false);expect(f.button.hidden).toBe(true);expect(f.status.textContent).toContain("keyboard microphone");});
});

describe("voice Grex context",()=>{
  it("uses the existing nine selectors without assigning execution authority",()=>{
    expect(VOICE_GREX_SELECTORS).toEqual(["achilles","neo","athene","raphael","cognigrex","romer-grex","eco-grex","emassc","lightspeed"]);
    expect(applyGrexDraft("review evidence","romer-grex")).toBe("@romer-grex review evidence");
    expect(grexDraftStatus("@romer-grex review evidence")).toContain("independent Desktop floor");
  });
  it("preserves explicit user routes and refuses unknown selections and truncation",()=>{
    expect(applyGrexDraft("@raphael /test","achilles")).toBe("@raphael /test");
    expect(applyGrexDraft("@custom /test","achilles")).toBe("@custom /test");
    expect(()=>applyGrexDraft("test","unknown")).toThrow("Unknown CGX selector");
    expect(()=>applyGrexDraft("x".repeat(4000),"achilles")).toThrow("Draft too long");
  });
  it("stops the recognizer after accepting one final result",()=>{
    const f=fixture();f.click();const r=FakeSpeech.last;
    r.onresult?.({results:[{isFinal:true,0:{transcript:"test"}}]});
    expect(r.aborted).toBe(true);
    r.onresult?.({results:[{isFinal:true,0:{transcript:"late"}}]});
    expect(f.input.value).toBe("Existing test");expect(f.events()).toBe(1);
  });
});

describe("conversation-local context", () => {
  it("recognises a single explicit mention in natural prose without interpreting email addresses", () => {
    expect(conversationalGrexContext("Ask @raphael to compare the model.")).toEqual({selector:"raphael",ambiguous:false});
    expect(conversationalGrexContext("Contact test@example.com")).toEqual({selector:null,ambiguous:false});
    expect(conversationalGrexContext("Ask @raphael and @athene")).toEqual({selector:null,ambiguous:true});
    expect(conversationalGrexContext("Ask @unknown for proof")).toEqual({selector:null,ambiguous:true});
  });
  it("does not overwrite explicit prose or silently add a second context", () => {
    expect(applyConversationalContext("Ask @raphael to compare", "neo")).toBe("Ask @raphael to compare");
    expect(applyConversationalContext("Ask @raphael and @athene", "neo")).toBe("Ask @raphael and @athene");
    expect(applyConversationalContext("Review the sources", "romer-grex")).toBe("@romer-grex Review the sources");
  });
});

describe("shared URL entry context", () => {
  it("selects existing registry contexts without treating a revision as admission", () => {
    for (const selector of VOICE_GREX_SELECTORS) {
      expect(grexContextFromSearch("?view=command&grex="+selector+"&cgx_state=S92"))
        .toEqual({selector,requestedState:"S92",ambiguous:false});
    }
    expect(grexContextFromSearch("?view=command")).toEqual({selector:null,requestedState:null,ambiguous:false});
  });
  it("rejects ambiguous, unknown and malformed parameters", () => {
    for (const search of ["?grex=neo&grex=achilles","?grex=unknown","?cgx_state=S92",
      "?grex=neo&cgx_state=invalid","?grex=neo&cgx_state=S91&cgx_state=S92",
      "?grex=%3Cscript%3E"]) {
      expect(grexContextFromSearch(search)).toEqual({selector:null,requestedState:null,ambiguous:true});
    }
  });
});


describe("loopback FileSpace entry expectation", () => {
  it("accepts only bounded exact hash and size on loopback", async () => {
    const {localCarrierExpectation} = await import("./filespaceReader");
    const hash = "a".repeat(64);
    const query = "?cgx_sha256="+hash+"&cgx_bytes=7364308";
    expect(localCarrierExpectation(query,"127.0.0.1")).toEqual({sha256:hash,bytes:7364308});
    expect(localCarrierExpectation(query,"example.com")).toBeNull();
    expect(localCarrierExpectation(query+"&cgx_bytes=10","localhost")).toBeNull();
    expect(localCarrierExpectation("?cgx_sha256="+hash+"&cgx_bytes=0","localhost")).toBeNull();
    expect(localCarrierExpectation("?cgx_sha256="+hash+"&cgx_bytes=99999999","localhost")).toBeNull();
  });
});
