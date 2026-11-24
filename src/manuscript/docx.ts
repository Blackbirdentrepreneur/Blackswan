// Reads the text of a .docx file entirely in the browser. A .docx is a zip archive;
// the body text lives in word/document.xml. No library and no network needed.

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  localHeaderOffset: number;
}

function readEntries(view: DataView): ZipEntry[] {
  // Find the End Of Central Directory record (signature 0x06054b50), scanning back from the end.
  let eocd = -1;
  for (let i = view.byteLength - 22; i >= Math.max(0, view.byteLength - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("Not a .docx file (no zip directory found).");
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const entries: ZipEntry[] = [];
  const dec = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (view.getUint32(p, true) !== 0x02014b50) throw new Error("Damaged .docx file.");
    const method = view.getUint16(p + 10, true);
    const compressedSize = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const localHeaderOffset = view.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(view.buffer, view.byteOffset + p + 46, nameLen));
    entries.push({ name, method, compressedSize, localHeaderOffset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function readEntry(buf: ArrayBuffer, e: ZipEntry): Promise<Uint8Array> {
  const view = new DataView(buf);
  const p = e.localHeaderOffset;
  if (view.getUint32(p, true) !== 0x04034b50) throw new Error("Damaged .docx file.");
  const start = p + 30 + view.getUint16(p + 26, true) + view.getUint16(p + 28, true);
  const raw = new Uint8Array(buf, start, e.compressedSize);
  if (e.method === 0) return raw;
  if (e.method === 8) return inflateRaw(raw);
  throw new Error("This .docx uses an unsupported compression method.");
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export function decodeXmlEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    if (e[0] === "#") return String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITIES[e.toLowerCase()] ?? _;
  });
}

/** Plain text from WordprocessingML: one line per paragraph. Deleted (tracked) text is skipped. */
export function textFromDocumentXml(xml: string): string {
  const body = xml.replace(/<w:del\b[\s\S]*?<\/w:del>/g, "");
  const paragraphs = body.split(/<\/w:p>/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    let line = "";
    for (const m of para.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>|<w:cr\/>/g)) {
      if (m[1] !== undefined) line += decodeXmlEntities(m[1]);
      else if (m[0] === "<w:tab/>") line += "\t";
      else line += "\n";
    }
    if (line.trim()) lines.push(line);
  }
  return lines.join("\n");
}

export async function docxToText(buf: ArrayBuffer): Promise<string> {
  const entries = readEntries(new DataView(buf));
  const doc = entries.find((e) => e.name === "word/document.xml");
  if (!doc) throw new Error("This file has no Word document body.");
  const xml = new TextDecoder().decode(await readEntry(buf, doc));
  // Footnotes are part of the manuscript too.
  const notes = entries.find((e) => e.name === "word/footnotes.xml");
  const notesText = notes ? textFromDocumentXml(new TextDecoder().decode(await readEntry(buf, notes))) : "";
  return [textFromDocumentXml(xml), notesText].filter(Boolean).join("\n");
}
