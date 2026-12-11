import { describe, expect, it } from "vitest";
import { countRidges } from "./ridgeCount.ts";
import { picture } from "./testPictures.ts";

// Ridges across the picture at y = 8, 16, 24, 32, 40.
const stripes = () => picture(40, 48).across(8).across(16).across(24).across(32).across(40).image;

describe("countRidges", () => {
  it("counts every ridge the line crosses between two points in furrows", () => {
    expect(countRidges(stripes(), { x: 20, y: 4 }, { x: 20, y: 44 })).toBe(5);
  });

  it("does not count the ridges the core and delta sit on", () => {
    expect(countRidges(stripes(), { x: 20, y: 8 }, { x: 20, y: 40 })).toBe(3);
  });

  it("counts the same on a slanted line", () => {
    expect(countRidges(stripes(), { x: 4, y: 12 }, { x: 36, y: 36 })).toBe(3);
  });
});
