/**
 * A small zip writer. Files are stored, not compressed: the zips this site
 * makes are mostly PNGs, which are compressed already.
 */

export interface ZipFile {
  /** The file's path in the zip, e.g. "q01-print.png". */
  name: string;
  data: Uint8Array;
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** The date and time in the old MS-DOS form zip files use. */
function dosTime(date: Date) {
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    day: ((Math.max(date.getFullYear(), 1980) - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

export function makeZip(files: ZipFile[], date = new Date()): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const { time, day } = dosTime(date);
  const entries = files.map((file) => ({ ...file, path: encoder.encode(file.name), crc: crc32(file.data) }));
  const localSize = entries.reduce((sum, e) => sum + 30 + e.path.length + e.data.length, 0);
  const centralSize = entries.reduce((sum, e) => sum + 46 + e.path.length, 0);
  const zip = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(zip.buffer);
  let at = 0;
  const u16 = (v: number) => {
    view.setUint16(at, v, true);
    at += 2;
  };
  const u32 = (v: number) => {
    view.setUint32(at, v, true);
    at += 4;
  };
  const bytes = (b: Uint8Array) => {
    zip.set(b, at);
    at += b.length;
  };

  /** The fields a file's local header and its central directory entry share. */
  const common = (e: (typeof entries)[number]) => {
    u16(20); // version needed: 2.0
    u16(0x0800); // flags: the name is UTF-8
    u16(0); // stored, not compressed
    u16(time);
    u16(day);
    u32(e.crc);
    u32(e.data.length);
    u32(e.data.length);
    u16(e.path.length);
    u16(0); // no extra field
  };

  const offsets: number[] = [];
  for (const e of entries) {
    offsets.push(at);
    u32(0x04034b50);
    common(e);
    bytes(e.path);
    bytes(e.data);
  }
  const centralStart = at;
  entries.forEach((e, i) => {
    u32(0x02014b50);
    u16(20); // made by: 2.0
    common(e);
    u16(0); // no comment
    u16(0); // disk 0
    u16(0); // no internal attributes
    u32(0); // no external attributes
    u32(offsets[i]);
    bytes(e.path);
  });
  const centralLength = at - centralStart;
  u32(0x06054b50);
  u16(0); // this disk
  u16(0); // the disk the directory starts on
  u16(entries.length);
  u16(entries.length);
  u32(centralLength);
  u32(centralStart);
  u16(0); // no comment
  return zip;
}
