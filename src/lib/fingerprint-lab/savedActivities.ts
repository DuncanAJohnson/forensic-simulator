import type { Activity } from "./activity.ts";
import type { KeyValueStore } from "./attempt.ts";
import { decodeActivity, encodeActivity } from "./link.ts";

/**
 * The teacher's activities, kept in their own browser (there are no accounts),
 * plus a backup file to move them to another computer or recover them after
 * clearing the browser. Each is stored as its student-link code, which is
 * compact and already versioned.
 */

export interface StoredActivity {
  id: string;
  code: string;
  savedAt: string;
}

export interface SavedActivity extends StoredActivity {
  activity: Activity;
}

/** Must never change once the site is live, or saved activities disappear. */
const KEY = "fingerprint-lab:activities";

function readStored(storage: KeyValueStore): StoredActivity[] {
  try {
    const stored = JSON.parse(storage.getItem(KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter(fits) : [];
  } catch {
    return [];
  }
}

function writeStored(storage: KeyValueStore, stored: StoredActivity[]) {
  storage.setItem(KEY, JSON.stringify(stored));
}

const fits = (s: StoredActivity) =>
  !!s &&
  typeof s.id === "string" &&
  typeof s.code === "string" &&
  typeof s.savedAt === "string" &&
  decodeActivity(s.code) !== null;

/** Every saved activity that still opens, most recently saved first. */
export function loadActivities(storage: KeyValueStore): SavedActivity[] {
  return readStored(storage)
    .map((s) => ({ ...s, activity: decodeActivity(s.code)! }))
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/** Saves an activity, replacing the one with this id if there is one. Returns its id. */
export function saveActivity(storage: KeyValueStore, activity: Activity, id = newId(), now = new Date()): string {
  const entry: StoredActivity = { id, code: encodeActivity(activity), savedAt: now.toISOString() };
  writeStored(storage, [...readStored(storage).filter((s) => s.id !== id), entry]);
  return id;
}

export function deleteActivity(storage: KeyValueStore, id: string) {
  writeStored(
    storage,
    readStored(storage).filter((s) => s.id !== id),
  );
}

/** Names what's in a backup file. Fixed forever, so old backups keep working. */
const FORMAT = "forensic-simulator-fingerprint-activities";
const VERSION = 1;

export function makeBackup(storage: KeyValueStore, now = new Date()): string {
  return JSON.stringify(
    { format: FORMAT, version: VERSION, createdAt: now.toISOString(), activities: readStored(storage) },
    null,
    2,
  );
}

export function backupFileName(now = new Date()): string {
  return `fingerprint-activities-backup-${now.toISOString().slice(0, 10)}.json`;
}

export type Backup = { ok: true; activities: StoredActivity[] } | { ok: false; error: string };

/** Reads and checks a backup file. Nothing is saved until it's merged. */
export function readBackup(text: string): Backup {
  const notOurs = { ok: false, error: "This file isn't a Fingerprint Generator backup." } as const;
  let file: { format?: unknown; version?: unknown; activities?: unknown };
  try {
    file = JSON.parse(text);
  } catch {
    return notOurs;
  }
  if (!file || file.format !== FORMAT || !Array.isArray(file.activities)) return notOurs;
  if (typeof file.version !== "number" || file.version > VERSION)
    return { ok: false, error: "This backup is from a newer version of the site. Reload the page and try again." };
  return { ok: true, activities: (file.activities as StoredActivity[]).filter(fits) };
}

export interface MergeResult {
  added: number;
  updated: number;
  unchanged: number;
}

/**
 * Adds a backup's activities to this browser. An activity already here (the
 * same id, or exactly the same activity) is never duplicated; it is replaced
 * only if the backup's copy was saved more recently. Nothing is deleted.
 */
export function mergeBackup(storage: KeyValueStore, incoming: StoredActivity[]): MergeResult {
  const stored = readStored(storage);
  const result: MergeResult = { added: 0, updated: 0, unchanged: 0 };
  for (const entry of incoming) {
    const same = stored.findIndex((s) => s.id === entry.id);
    if (same === -1) {
      if (stored.some((s) => s.code === entry.code)) result.unchanged++;
      else {
        stored.push(entry);
        result.added++;
      }
    } else if (stored[same].code !== entry.code && entry.savedAt > stored[same].savedAt) {
      stored[same] = entry;
      result.updated++;
    } else {
      result.unchanged++;
    }
  }
  writeStored(storage, stored);
  return result;
}
