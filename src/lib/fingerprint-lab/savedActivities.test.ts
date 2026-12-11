import { describe, expect, it } from "vitest";
import type { Activity } from "./activity.ts";
import {
  deleteActivity,
  loadActivities,
  makeBackup,
  mergeBackup,
  readBackup,
  saveActivity,
} from "./savedActivities.ts";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

const activity = (title: string, seed = 1): Activity => ({
  title,
  matchThreshold: 8,
  questions: [{ kind: "classify", print: { seed, settings: { subtype: "left-loop" } } }],
});

const titles = (storage: ReturnType<typeof memoryStorage>) => loadActivities(storage).map((s) => s.activity.title);

describe("the teacher's saved activities", () => {
  it("lists what was saved, newest first", () => {
    const storage = memoryStorage();
    saveActivity(storage, activity("Alpha"), undefined, new Date("2026-01-01"));
    saveActivity(storage, activity("Beta"), undefined, new Date("2026-02-01"));
    expect(titles(storage)).toEqual(["Beta", "Alpha"]);
  });

  it("updates an activity in place when saved again under its id", () => {
    const storage = memoryStorage();
    const id = saveActivity(storage, activity("Alpha"));
    saveActivity(storage, activity("Alpha, edited", 2), id);
    expect(titles(storage)).toEqual(["Alpha, edited"]);
    expect(loadActivities(storage)[0].activity.questions[0]).toMatchObject({ print: { seed: 2 } });
  });

  it("deletes an activity", () => {
    const storage = memoryStorage();
    const id = saveActivity(storage, activity("Alpha"));
    saveActivity(storage, activity("Beta"));
    deleteActivity(storage, id);
    expect(titles(storage)).toEqual(["Beta"]);
  });

  it("skips anything saved that no longer opens", () => {
    const storage = memoryStorage();
    saveActivity(storage, activity("Alpha"));
    const saved = JSON.parse(storage.getItem("fingerprint-lab:activities")!);
    saved.push({ id: "broken", code: "!!", savedAt: "2026-01-01T00:00:00.000Z" });
    storage.setItem("fingerprint-lab:activities", JSON.stringify(saved));
    expect(titles(storage)).toEqual(["Alpha"]);
    storage.setItem("fingerprint-lab:activities", "{not json");
    expect(titles(storage)).toEqual([]);
  });
});

describe("backing up the teacher's activities", () => {
  it("brings every activity to another browser", () => {
    const mine = memoryStorage();
    saveActivity(mine, activity("Alpha"));
    saveActivity(mine, activity("Beta"));
    const backup = readBackup(makeBackup(mine));
    if (!backup.ok) throw new Error(backup.error);
    const theirs = memoryStorage();
    expect(mergeBackup(theirs, backup.activities)).toEqual({ added: 2, updated: 0, unchanged: 0 });
    expect(titles(theirs).sort()).toEqual(["Alpha", "Beta"]);
  });

  it("doesn't duplicate activities already there, and keeps the newer edit", () => {
    const mine = memoryStorage();
    const id = saveActivity(mine, activity("Alpha"), undefined, new Date("2026-01-01"));
    saveActivity(mine, activity("Beta"), undefined, new Date("2026-01-01"));
    const backup = readBackup(makeBackup(mine));
    if (!backup.ok) throw new Error(backup.error);
    saveActivity(mine, activity("Alpha, edited later", 5), id, new Date("2026-03-01"));
    expect(mergeBackup(mine, backup.activities)).toEqual({ added: 0, updated: 0, unchanged: 2 });
    expect(titles(mine).sort()).toEqual(["Alpha, edited later", "Beta"]);
  });

  it("brings in a newer edit from the backup", () => {
    const mine = memoryStorage();
    const id = saveActivity(mine, activity("Alpha"), undefined, new Date("2026-01-01"));
    const other = memoryStorage();
    const first = readBackup(makeBackup(mine));
    if (!first.ok) throw new Error(first.error);
    mergeBackup(other, first.activities);
    saveActivity(other, activity("Alpha v2", 9), id, new Date("2026-04-01"));
    const backup = readBackup(makeBackup(other));
    if (!backup.ok) throw new Error(backup.error);
    expect(mergeBackup(mine, backup.activities)).toEqual({ added: 0, updated: 1, unchanged: 0 });
    expect(titles(mine)).toEqual(["Alpha v2"]);
  });

  it("refuses a file that isn't a backup", () => {
    expect(readBackup("hello").ok).toBe(false);
    expect(readBackup(JSON.stringify({ format: "something-else", version: 1 })).ok).toBe(false);
    expect(readBackup(JSON.stringify({ format: "forensic-simulator-fingerprint-activities", version: 99, activities: [] })).ok).toBe(false);
  });
});
