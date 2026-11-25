import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { readFileText } from "../src/files/extract";
import { scanText } from "../src/detect";

function fixture(name: string, type = "") {
  const buf = readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  return { name, type, size: buf.byteLength, arrayBuffer: async () => ab };
}
const ALL = { groups: {}, entropyCheck: true, customWords: [] };
async function types(name: string) {
  const r = await readFileText(fixture(name));
  if (!r.ok) throw new Error(`${name}: ${r.reason}`);
  return { text: r.text, found: scanText(r.text, ALL).map((f) => f.type) };
}

describe("reading files to check before upload", () => {
  test("PDF with standard fonts (compressed, two pages)", async () => {
    const { text, found } = await types("statement.pdf");
    expect(text).toContain("Card on file: 4111 1111 1111 1111");
    expect(found).toEqual(expect.arrayContaining(["email", "card", "iban"]));
  });
  test("PDF with an embedded font and a ToUnicode map", async () => {
    const { text, found } = await types("unicode.pdf");
    expect(text).toContain("Café notes");
    expect(found).toContain("phone");
  });
  test("Excel keeps numbers stored as numbers", async () => {
    expect((await types("cards.xlsx")).found).toEqual(expect.arrayContaining(["card", "email"]));
  });
  test("PowerPoint", async () => {
    expect((await types("deck.pptx")).found).toContain("api_key");
  });
  test("Word", async () => {
    expect((await types("sample.docx")).text).toContain("Corran Point");
  });
  test("RTF", async () => {
    const { text, found } = await types("notes.rtf");
    expect(text).toContain("Café");
    expect(found).toContain("password");
  });
  test("plain text and unknown binary", async () => {
    const t = { name: "x.csv", type: "text/csv", size: 20, arrayBuffer: async () => new TextEncoder().encode("a@b.co,1\n").buffer };
    expect((await readFileText(t)).ok).toBe(true);
    const bin = { name: "blob.bin", type: "", size: 8, arrayBuffer: async () => new Uint8Array([0, 1, 2, 3, 0, 5, 6, 7]).buffer };
    expect(await readFileText(bin)).toEqual({ ok: false, reason: "unsupported", kind: "bin" });
    const img = { name: "id.jpg", type: "image/jpeg", size: 8, arrayBuffer: async () => new ArrayBuffer(8) };
    expect((await readFileText(img)).ok).toBe(false);
  });
});
