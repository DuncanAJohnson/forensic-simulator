import { describe, expect, it } from "vitest";
import { findMinutiae } from "./minutiae.ts";
import { picture } from "./testPictures.ts";

const PERIOD = 8;

describe("findMinutiae", () => {
  it("finds nothing in plain parallel ridges", () => {
    const { image } = picture(96, 40).across(4).across(12).across(20).across(28).across(36);
    expect(findMinutiae(image, { period: PERIOD })).toEqual([]);
  });

  it("finds a ridge ending where a ridge stops between its neighbours", () => {
    const { image } = picture(96, 40).across(4).across(12).ridge([-2, 20], [48, 20]).across(28).across(36);
    const found = findMinutiae(image, { period: PERIOD });
    expect(found).toHaveLength(1);
    expect(found[0].kind).toBe("ridge-ending");
    expect(found[0].at.x).toBeCloseTo(48, -1);
    expect(found[0].at.y).toBeCloseTo(20, -1);
  });

  it("finds a bifurcation where one ridge forks into two", () => {
    const { image } = picture(96, 40)
      .across(4)
      .ridge([-2, 20], [44, 20], [56, 15], [97, 15])
      .ridge([44, 20], [56, 25], [97, 25])
      .across(36);
    const found = findMinutiae(image, { period: PERIOD });
    expect(found).toHaveLength(1);
    expect(found[0].kind).toBe("bifurcation");
    expect(found[0].at.x).toBeCloseTo(44, -1);
    expect(found[0].at.y).toBeCloseTo(20, -1);
  });

  it("finds a dot sitting alone between two ridges", () => {
    const { image } = picture(96, 40).across(4).across(12).dot(48, 20).across(28).across(36);
    expect(findMinutiae(image, { period: PERIOD })).toEqual([
      { kind: "dot", at: expect.objectContaining({ x: expect.closeTo(48, 0), y: expect.closeTo(20, 0) }) },
    ]);
  });

  it("finds a short ridge as one minutia, not two endings", () => {
    const { image } = picture(96, 40).across(4).across(12).ridge([38, 20], [58, 20]).across(28).across(36);
    const found = findMinutiae(image, { period: PERIOD });
    expect(found).toHaveLength(1);
    expect(found[0].kind).toBe("short-ridge");
    expect(found[0].at.x).toBeCloseTo(48, -1);
    expect(found[0].at.y).toBeCloseTo(20, -1);
  });

  it("finds an enclosure where a ridge splits and joins up again", () => {
    const { image } = picture(96, 40)
      .across(4)
      .ridge([-2, 20], [36, 20], [42, 15], [54, 15], [60, 20], [97, 20])
      .ridge([36, 20], [42, 25], [54, 25], [60, 20])
      .across(36);
    const found = findMinutiae(image, { period: PERIOD });
    expect(found).toHaveLength(1);
    expect(found[0].kind).toBe("enclosure");
    expect(found[0].at.x).toBeCloseTo(48, -1);
    expect(found[0].at.y).toBeCloseTo(20, -1);
  });

  it("finds a spur where a short hook leaves a ridge", () => {
    const { image } = picture(96, 40).across(4).across(12).across(24).ridge([44, 24], [52, 18]).across(36);
    const found = findMinutiae(image, { period: PERIOD });
    expect(found).toHaveLength(1);
    expect(found[0].kind).toBe("spur");
    expect(found[0].at.x).toBeCloseTo(44, -1);
    expect(found[0].at.y).toBeCloseTo(24, -1);
  });

  it("finds a bridge where a short ridge crosses between two neighbours", () => {
    const { image } = picture(96, 40).across(4).across(16).across(24).ridge([46, 16], [50, 24]).across(36);
    const found = findMinutiae(image, { period: PERIOD });
    expect(found).toHaveLength(1);
    expect(found[0].kind).toBe("bridge");
    expect(found[0].at.x).toBeCloseTo(48, -1);
    expect(found[0].at.y).toBeCloseTo(20, -1);
  });

  it("finds a double bifurcation where a fork forks again straight away", () => {
    const { image } = picture(96, 48)
      .across(4)
      .ridge([-2, 24], [36, 24], [44, 17], [50, 17])
      .ridge([50, 17], [58, 13], [97, 13])
      .ridge([50, 17], [58, 21], [97, 21])
      .ridge([36, 24], [44, 31], [97, 31])
      .across(44);
    const found = findMinutiae(image, { period: PERIOD });
    expect(found).toHaveLength(1);
    expect(found[0].kind).toBe("double-bifurcation");
    expect(found[0].at.x).toBeCloseTo(43, -1);
    expect(found[0].at.y).toBeCloseTo(20, -1);
  });

  it("finds a trifurcation where one ridge splits into three", () => {
    const { image } = picture(96, 48)
      .across(4)
      .ridge([-2, 24], [40, 24], [97, 24])
      .ridge([40, 24], [50, 15], [97, 15])
      .ridge([40, 24], [50, 33], [97, 33])
      .across(44);
    const found = findMinutiae(image, { period: PERIOD });
    expect(found).toHaveLength(1);
    expect(found[0].kind).toBe("trifurcation");
    expect(found[0].at.x).toBeCloseTo(40, -1);
    expect(found[0].at.y).toBeCloseTo(24, -1);
  });
});
