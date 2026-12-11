// Reads and writes numbers a few bits at a time, so a student link spends
// only the bits each field needs.

export class BitWriter {
  private bytes: number[] = [];
  private bitCount = 0;

  write(value: number, bits: number) {
    for (let bit = bits - 1; bit >= 0; bit--) {
      if (this.bitCount % 8 === 0) this.bytes.push(0);
      if ((value >> bit) & 1)
        this.bytes[this.bytes.length - 1] |= 0x80 >> (this.bitCount % 8);
      this.bitCount++;
    }
  }

  finish(): Uint8Array {
    return Uint8Array.from(this.bytes);
  }
}

export class BitReader {
  private bitCount = 0;
  private bytes: Uint8Array;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }

  /** Throws when the bytes run out. */
  read(bits: number): number {
    let value = 0;
    for (let i = 0; i < bits; i++) {
      const byte = this.bytes[this.bitCount >> 3];
      if (byte === undefined) throw new Error("Ran out of bits");
      value = (value << 1) | ((byte >> (7 - (this.bitCount % 8))) & 1);
      this.bitCount++;
    }
    return value;
  }

  /** True when fewer than 8 bits are left, which are padding. */
  get done(): boolean {
    return this.bytes.length * 8 - this.bitCount < 8;
  }
}
