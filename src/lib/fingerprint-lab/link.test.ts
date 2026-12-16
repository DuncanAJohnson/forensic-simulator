import { describe, expect, it } from "vitest";
import type { Activity } from "./activity.ts";
import { decodeActivity, encodeActivity, studentLink } from "./link.ts";

const activity: Activity = {
  title: "Period 3: Pattern types 🔍",
  matchThreshold: 8,
  questions: [
    { kind: "classify", print: { seed: 1, settings: { subtype: "left-loop" } } },
    {
      kind: "classify",
      print: { seed: 2147483647, settings: { subtype: "tented-arch", condition: { partial: true, rotated: true } } },
    },
    {
      kind: "classify",
      print: { seed: 90210, settings: { subtype: "double-loop-whorl", condition: { smudged: true } } },
    },
  ],
};

describe("student links", () => {
  it("rebuilds the activity exactly", () => {
    expect(decodeActivity(encodeActivity(activity))).toEqual(activity);
  });

  it("rebuilds Minutiae questions of both styles", () => {
    const withMinutiae: Activity = {
      ...activity,
      questions: [
        { kind: "minutiae", style: "name", count: 6, kinds: null, print: { seed: 5, settings: { subtype: "plain-whorl" } } },
        {
          kind: "minutiae",
          style: "find",
          count: 12,
          kinds: ["bifurcation", "spur"],
          print: { seed: 6, settings: { subtype: "right-loop", condition: { smudged: true } } },
        },
        ...activity.questions,
      ],
    };
    expect(decodeActivity(encodeActivity(withMinutiae))).toEqual(withMinutiae);
  });

  it("treats a clean print and an empty condition the same", () => {
    const clean = { ...activity, questions: [activity.questions[0]] };
    const empty: Activity = {
      ...clean,
      questions: [{ kind: "classify", print: { seed: 1, settings: { subtype: "left-loop", condition: {} } } }],
    };
    expect(encodeActivity(empty)).toBe(encodeActivity(clean));
  });

  // Links already shared with students must keep opening, forever. If this
  // fails, the format changed: add a new version instead of changing this one.
  it("still opens a version 1 link", () => {
    const shared = "ATigyuTS3shAZnRAoMLo6Mrk3EDo8uDK5kHhPykagMAAAAAQB_____1AABYGKIA";
    expect(decodeActivity(shared)).toEqual(activity);
  });

  it("still opens a version 1 link with Minutiae questions", () => {
    expect(decodeActivity("ARCa0tzq6NLCyoCIwAAAAACoGxAgAAABig")).toEqual({
      title: "Minutiae",
      matchThreshold: 8,
      questions: [
        { kind: "minutiae", style: "name", count: 6, kinds: null, print: { seed: 5, settings: { subtype: "plain-whorl" } } },
        {
          kind: "minutiae",
          style: "find",
          count: 12,
          kinds: ["bifurcation", "spur"],
          print: { seed: 6, settings: { subtype: "right-loop", condition: { smudged: true } } },
        },
      ],
    });
  });

  it("rebuilds Compare questions, keeping which known print is the same finger", () => {
    const withCompare: Activity = {
      ...activity,
      matchThreshold: 10,
      questions: [
        {
          kind: "compare",
          unknown: { seed: 77, settings: { subtype: "left-loop", condition: { partial: true, rotated: true } } },
          knowns: [{ seed: 77, settings: { subtype: "left-loop" } }],
        },
        {
          kind: "compare",
          unknown: { seed: 90, settings: { subtype: "plain-whorl", condition: { smudged: true } } },
          knowns: [
            { seed: 91, settings: { subtype: "plain-whorl" } },
            { seed: 90, settings: { subtype: "right-loop" } },
            { seed: 90, settings: { subtype: "plain-whorl" } },
          ],
        },
      ],
    };
    expect(decodeActivity(encodeActivity(withCompare))).toEqual(withCompare);
  });

  it("refuses a Compare question with no known print", () => {
    const empty: Activity = {
      ...activity,
      questions: [{ kind: "compare", unknown: { seed: 1, settings: { subtype: "plain-arch" } }, knowns: [] }],
    };
    expect(() => encodeActivity(empty)).toThrow();
  });

  it("keeps the link short", () => {
    const long: Activity = {
      title: "Unit 4 review",
      matchThreshold: 8,
      questions: Array.from({ length: 20 }, (_, i) => ({
        kind: "classify" as const,
        print: { seed: 1_000_000_000 + i, settings: { subtype: "plain-whorl" as const } },
      })),
    };
    expect(studentLink("https://forensicsimulator.com", long).length).toBeLessThan(250);
  });

  it("puts the activity after the # of the Fingerprint Lab address", () => {
    expect(studentLink("https://forensicsimulator.com", activity)).toBe(
      `https://forensicsimulator.com/fingerprint-lab/a#${encodeActivity(activity)}`,
    );
  });

  it.each([
    ["nothing", ""],
    ["text that isn't base64url", "not a link!"],
    ["a link cut short", encodeActivity(activity).slice(0, 20)],
    ["a newer version", "Bw" + encodeActivity(activity).slice(2)],
  ])("refuses %s", (_, text) => {
    expect(decodeActivity(text)).toBeNull();
  });

  it("refuses to make a link with no questions or too long a title", () => {
    expect(() => encodeActivity({ ...activity, questions: [] })).toThrow();
    expect(() => encodeActivity({ ...activity, title: "x".repeat(200) })).toThrow();
  });
});
