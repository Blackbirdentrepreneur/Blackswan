import { FREE_MANUSCRIPT_LIMIT } from "../shared/settings";
import { KEYS, get, getHashSalt, getManuscripts, getSettings, set } from "../shared/storage";
import type { ManuscriptRecord } from "../shared/types";
import { fingerprintManuscript, type LoadedManuscript } from "./fingerprint";

export class ManuscriptLimitError extends Error {}

/** Fingerprint text and store only the hashes. The caller drops the text afterwards. */
export async function addManuscript(name: string, text: string, onProgress?: (done: number, total: number) => void): Promise<ManuscriptRecord> {
  const [settings, existing] = await Promise.all([getSettings(), getManuscripts()]);
  if (!settings.pro && existing.length >= FREE_MANUSCRIPT_LIMIT) {
    throw new ManuscriptLimitError(`Shield Free protects ${FREE_MANUSCRIPT_LIMIT} manuscript. Shield Pro protects unlimited manuscripts.`);
  }
  const salt = await getHashSalt();
  const { hashes, wordCount } = await fingerprintManuscript(text, salt, onProgress);
  if (hashes.length === 0) throw new Error("That text is too short to fingerprint (it needs at least 8 words).");
  const record: ManuscriptRecord = {
    id: crypto.randomUUID(),
    name: name.trim() || "Untitled manuscript",
    createdAt: new Date().toISOString(),
    wordCount,
    chunkCount: hashes.length,
  };
  await set(KEYS.manuscriptHashes(record.id), hashes);
  await set(KEYS.manuscripts, [...existing, record]);
  return record;
}

export async function removeManuscript(id: string): Promise<void> {
  const existing = await getManuscripts();
  await set(KEYS.manuscripts, existing.filter((m) => m.id !== id));
  await chrome.storage.local.remove(KEYS.manuscriptHashes(id));
}

export async function renameManuscript(id: string, name: string): Promise<void> {
  const existing = await getManuscripts();
  await set(
    KEYS.manuscripts,
    existing.map((m) => (m.id === id ? { ...m, name: name.trim() || m.name } : m)),
  );
}

/**
 * Manuscripts used for matching. On Free, only the first one counts, so a downgrade from Pro
 * keeps the others stored (and protected again on upgrade) without silently exceeding the plan.
 */
export async function loadManuscriptsForMatching(pro: boolean): Promise<LoadedManuscript[]> {
  const records = await getManuscripts();
  const active = pro ? records : records.slice(0, FREE_MANUSCRIPT_LIMIT);
  const out: LoadedManuscript[] = [];
  for (const r of active) {
    const hashes = (await get<string[]>(KEYS.manuscriptHashes(r.id))) ?? [];
    out.push({ id: r.id, name: r.name, hashes: new Set(hashes) });
  }
  return out;
}
