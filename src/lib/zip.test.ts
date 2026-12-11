import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { crc32, makeZip } from "./zip.ts";

const text = (s: string) => new TextEncoder().encode(s);

describe("crc32", () => {
  it("gives the standard check value", () => {
    expect(crc32(text("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });
});

describe("makeZip", () => {
  const files = [
    { name: "answers.txt", data: text("Q1: plain arch\n") },
    { name: "q01-print.png", data: Uint8Array.from({ length: 300 }, (_, i) => (i * 7) % 256) },
  ];

  it("starts with a file header and ends with the end-of-archive record", () => {
    const zip = makeZip(files, new Date(2026, 11, 11, 9, 30));
    const view = new DataView(zip.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    const end = zip.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(2);
  });

  // Python's zipfile is a second, independent reader of the format.
  it.runIf(hasPython())("opens in a real zip reader with every file intact", () => {
    const folder = mkdtempSync(join(tmpdir(), "zip-test-"));
    const path = join(folder, "pack.zip");
    writeFileSync(path, makeZip(files));
    const listing = execFileSync("python3", [
      "-c",
      "import sys, zipfile, json; z = zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps({n: list(z.read(n)) for n in z.namelist()}))",
      path,
    ]).toString();
    const read = JSON.parse(listing) as Record<string, number[]>;
    expect(Object.keys(read)).toEqual(["answers.txt", "q01-print.png"]);
    expect(Uint8Array.from(read["q01-print.png"])).toEqual(files[1].data);
    expect(readFileSync(path).length).toBeGreaterThan(300);
  });
});

function hasPython() {
  try {
    execFileSync("python3", ["--version"]);
    return true;
  } catch {
    return false;
  }
}
