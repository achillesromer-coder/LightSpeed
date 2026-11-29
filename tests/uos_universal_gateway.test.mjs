import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { test } from "node:test";
import assert from "node:assert/strict";

const html = readFileSync(new URL("../docs/romer-web-hooks/uos_universal_gateway_embed.html", import.meta.url), "utf8");
const script = html.match(/<script>\s*([\s\S]*?)\s*<\/script>/)?.[1];
const list = script?.match(/var routes = \[([\s\S]*?)\n  \];/)?.[1];
const rows = [...(list || "").matchAll(/^\s*\["(\/[^"]*)", "([^"]+)", "([^"]+)", "([^"]+)", "(observed|historical|candidate|missing-404)"\],?$/gm)];
const paths = rows.map((row) => row[1]);

function boot(href, configuration = {}) {
  const attributes = new Map(Object.entries(configuration));
  const events = [];
  const element = (tag) => ({
    tagName: tag,
    children: [],
    textContent: "",
    appendChild(child) { this.children.push(child); return child; },
    getAttribute(key) { return attributes.get(key) ?? null; },
    setAttribute(key, value) { attributes.set(key, value); },
    listeners: {},
    addEventListener(type, handler) { this.listeners[type] = handler; },
    remove() { this.removed = true; },
  });
  const root = element("div");
  const url = new URL(href);
  const context = {
    window: {
      location: { href: url.href, origin: url.origin },
      dispatchEvent(event) { events.push(event); }
    },
    document: {
      getElementById(id) { return id === "cgx-uos-gateway" ? root : null; },
      createElement: element
    },
    navigator: {},
    URL,
    CustomEvent: class {
      constructor(type, opts) { this.type = type; this.detail = opts.detail; }
    }
  };
  new Script(script).runInNewContext(context, { timeout: 200 });
  return { descriptor: events.find((event) => event.type === "cgx:public-route-discovered")?.detail, root };
}

test("inline gateway compiles without network imports", () => {
  assert.ok(script, "missing inline route resolver");
  assert.doesNotThrow(() => new Script(script));
  assert.doesNotMatch(script, /\bfetch\s*\(|\bWebSocket\s*\(|\bXMLHttpRequest\s*\(/);
  assert.doesNotMatch(script, /\blocalStorage\b|\bsessionStorage\b/);
  assert.doesNotMatch(script, /\beval\s*\(|\bFunction\s*\(/);
});

test("one unique public route per canonical URL, including previously unconnected routes", () => {
  assert.equal(rows.length, 51);
  assert.equal(new Set(paths).size, rows.length);
  for (const expected of [
    "/", "/aus", "/green", "/green/future", "/green/embedded",
    "/green/second-cycle", "/gmat", "/mpl-engine", "/raphael", "/docs",
    "/uos", "/cgx", "/cgx/load", "/cgx/fs", "/cgx/ds", "/cgx/ps",
    "/cgx/profile", "/cgx/ccc", "/cgx/cyc", "/cgx/doom",
    "/cgx/achilles", "/cgx/neo", "/cgx/athene", "/cgx/raphael",
    "/w1-data", "/w2-data", "/w3-data", "/w4-data", "/w5-data", "/w6-data"
  ]) assert.ok(paths.includes(expected), "missing route " + expected);
  const missing = rows.filter((row) => row[1].startsWith("/w") && row[1].endsWith("-data"));
  assert.equal(missing.length, 6);
  assert.ok(missing.every((row) => row[5] === "missing-404"));
});

test("public route resolves without authenticating or running any command", () => {
  const current = boot("https://romer.industries/green/embedded");
  assert.equal(current.descriptor.route, "/green/embedded");
  assert.equal(current.descriptor.facet, "eco");
  assert.equal(current.descriptor.execution_authorized, false);
  assert.equal(current.descriptor.peer_identity_verified, false);
  assert.equal(current.descriptor.rights, "public_metadata_only");
  assert.equal(current.descriptor.ternary_shape, "unresolved");

  const home = boot("https://romer.industries/");
  assert.equal(home.descriptor.route, "/");
  const uppercase = boot("https://romer.industries/CGX/LOAD/");
  assert.equal(uppercase.descriptor.route, "/cgx/load");
  assert.equal(uppercase.descriptor.facet, "load");

  const virtualFacet = boot("https://romer.industries/uos/raphael");
  assert.equal(virtualFacet.descriptor.page_type, "virtual-facet");
  assert.equal(virtualFacet.descriptor.route_evidence, "candidate");
  assert.equal(virtualFacet.descriptor.authority, "none");

  const unavailable = boot("https://romer.industries/w3-data");
  assert.equal(unavailable.descriptor.route_evidence, "missing-404");

  const unknown = boot("https://romer.industries/random-private-path");
  assert.equal(unknown.descriptor.page_type, "unmapped");
  assert.equal(unknown.descriptor.authority, "none");
});

test("URL is a non-authoritative selector; only visitor public descriptor can leave the page", () => {
  assert.match(script, /u\.origin !== window\.location\.origin/);
  assert.match(script, /rights: "public_metadata_only"/);
  assert.match(script, /authority: "none"/);
  assert.match(script, /execution_authorized: false/);
  assert.match(script, /peer_identity_verified: false/);
  assert.match(script, /signing_verified: false/);
  assert.match(script, /ternary_shape: "unresolved"/);
  assert.match(script, /button\.addEventListener\("click"/);
  assert.match(script, /cgx:public-route-discovered/);
});

test("embed is one self-contained, namespaced visual surface", () => {
  assert.match(html, /id="cgx-uos-gateway"/);
  assert.match(html, /data-mounted/);
  assert.match(html, /@media\(max-width:650px\)/);
  assert.match(html, /<style>/);
  assert.doesNotMatch(html, /<iframe|<script\s+src=/); // no eager frame or remote script at boot
});

function descendants(root) {
  return [root, ...root.children.flatMap(descendants)].filter(node => !node.removed);
}
const endpoint = "https://example.com/cgx/";
const config = {
  "data-cgx-endpoint": endpoint,
  "data-cgx-facet": "auto"
};
test("generic site address resolves four spaces without copying any application", () => {
  for (const [path, facet, view] of [
    ["/", "unispace", "home"],
    ["/filespace", "filespace", "files"],
    ["/dataspace", "dataspace", "records"],
    ["/printspace", "printspace", "print"],
  ]) {
    const {descriptor, root} = boot("https://website.example" + path, config);
    assert.equal(descriptor.addressed_facet, facet);
    assert.equal(descriptor.addressed_view, view);
    assert.equal(descriptor.authority, "none");
    assert.equal(descriptor.presentation_transport, "configured_https_entry");
    const nodes = descendants(root);
    const link = nodes.find(node => node.className === "cgx-uos-open");
    assert.equal(link.href, endpoint + (view === "home" ? "" : "#view=" + view));
    assert.equal(link.rel, "noopener noreferrer");
    assert.ok(!nodes.some(node => node.tagName === "iframe"));
  }
});
test("explicit site-author facet and endpoint win; query strings cannot override them", () => {
  const result = boot("https://website.example/custom?endpoint=https://evil.example&facet=agent", {...config,"data-cgx-facet":"filespace"});
  assert.equal(result.descriptor.addressed_view,"files");
  assert.equal(descendants(result.root).find(node=>node.className==="cgx-uos-open").href,endpoint+"#view=files");
});
test("unsafe or unresolved addresses fail closed", () => {
  for (const unsafe of ["http://example.com/","javascript:alert(1)","https://name:password@example.com/","https://example.com/?token=foo","https://example.com/#view=files"]) {
    const result=boot("https://website.example/filespace", {...config,"data-cgx-endpoint":unsafe});
    assert.equal(result.descriptor.presentation_transport,"held");
    assert.ok(!descendants(result.root).some(node=>node.className==="cgx-uos-open"));
  }
  for (const facet of ["__proto__","constructor","unknown"]) {
    const result=boot("https://website.example/filespace", {...config,"data-cgx-facet":facet});
    assert.equal(result.descriptor.presentation_transport,"held");
  }
});
test("frame is opt-in and user initiated, and preserves direct entry", () => {
  const {root}=boot("https://website.example/filespace",{...config,"data-cgx-frame":"manual","data-cgx-presentation":"inline"});
  let nodes=descendants(root);
  assert.ok(!nodes.some(node=>node.tagName==="iframe"));
  const button=nodes.find(node=>node.textContent==="Open here");
  assert.ok(button);
  button.listeners.click();
  nodes=descendants(root);
  const frame=nodes.find(node=>node.tagName==="iframe");
  assert.equal(frame.src,endpoint+"#view=files");
  assert.ok(nodes.some(node=>node.className==="cgx-uos-open"));
});
test("same-origin endpoint is direct navigation only", () => {
  const {root}=boot("https://example.com/filespace",{...config,"data-cgx-frame":"manual","data-cgx-presentation":"inline"});
  assert.ok(!descendants(root).some(node=>node.textContent==="Open here"));
});
