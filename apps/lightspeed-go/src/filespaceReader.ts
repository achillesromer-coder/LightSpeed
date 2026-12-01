import template from "../../../UniSpace/FileSpace.html?raw";
import stylesheet from "../../../UniSpace/unispace.css?raw";
import script from "../../../UniSpace/filespace.js?raw";

/** A local file digest is an expected byte identity, not a native authority grant. */
export function localCarrierExpectation(search: string, hostname: string): {sha256:string; bytes:number} | null {
  if (!["127.0.0.1", "localhost", "[::1]"].includes(hostname)) return null;
  const params = new URLSearchParams(search);
  const hashes = params.getAll("cgx_sha256"), sizes = params.getAll("cgx_bytes");
  if (hashes.length !== 1 || sizes.length !== 1 || !/^[a-f0-9]{64}$/.test(hashes[0]) ||
      !/^[1-9][0-9]{0,7}$/.test(sizes[0])) return null;
  const bytes = Number(sizes[0]);
  if (bytes > 16*1024*1024) return null;
  return {sha256:hashes[0],bytes};
}

export function readerDocument(expectation: {sha256:string; bytes:number} | null = null): string {
  const doc = new DOMParser().parseFromString(template, "text/html");
  doc.querySelector("header")?.remove();
  doc.querySelector("footer a")?.remove();
  doc.querySelector("link[rel=stylesheet]")?.remove();
  const style = doc.createElement("style");
  style.textContent = stylesheet;
  doc.head.append(style);
  const policy = doc.createElement("meta");
  policy.httpEquiv = "Content-Security-Policy";
  policy.content = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'";
  doc.head.prepend(policy);
  const digest = import.meta.env.VITE_UNISPACE_REVIEW_SHA256;
  const size = Number(import.meta.env.VITE_UNISPACE_REVIEW_BYTES);
  if (/^[0-9a-f]{64}$/.test(digest ?? "") && Number.isSafeInteger(size) && size > 0 && size <= 16*1024*1024) {
    const main = doc.querySelector("main")!;
    main.dataset.librarySha = digest;
    main.dataset.librarySize = String(size);
  }
  if (expectation && /^[0-9a-f]{64}$/.test(expectation.sha256) &&
      Number.isSafeInteger(expectation.bytes) && expectation.bytes > 0 && expectation.bytes <= 16*1024*1024) {
    const main = doc.querySelector("main")!;
    main.dataset.localCarrierSha = expectation.sha256;
    main.dataset.localCarrierSize = String(expectation.bytes);
  }
  doc.querySelector("script[src]")?.remove();
  const reader = doc.createElement("script");
  reader.textContent = script;
  doc.body.append(reader);
  return "<!doctype html>" + doc.documentElement.outerHTML;
}
