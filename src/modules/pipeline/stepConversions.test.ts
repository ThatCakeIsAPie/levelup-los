import { describe, expect, it } from "vitest";
import { MIN_SAMPLE, type PipelineColumn } from "@/data";
import {
  computeColumnConversions,
  conversionOutlineTone,
  formatConversionRate,
} from "./stepConversions";

describe("formatConversionRate", () => {
  it("returns en-dash when denominator is zero or below MIN_SAMPLE", () => {
    expect(formatConversionRate(0, 0)).toEqual({ rate: null, display: "–" });
    expect(formatConversionRate(MIN_SAMPLE - 1, 5)).toEqual({
      rate: null,
      display: "–",
    });
  });

  it("computes rounded integer percentage once sample reaches MIN_SAMPLE", () => {
    expect(formatConversionRate(MIN_SAMPLE, 5)).toEqual({
      rate: 50,
      display: "50%",
    });
    expect(formatConversionRate(12, 4)).toEqual({
      rate: 33,
      display: "33%",
    });
  });
});

describe("conversionOutlineTone", () => {
  it("returns ideal (no outline) at or above ideal target", () => {
    expect(conversionOutlineTone(50, 50)).toBe("ideal");
    expect(conversionOutlineTone(65, 50)).toBe("ideal");
  });

  it("returns warn (light orange) when below ideal but above half ideal", () => {
    expect(conversionOutlineTone(40, 50)).toBe("warn");
    expect(conversionOutlineTone(26, 50)).toBe("warn");
  });

  it("returns bad (red) at or below half the ideal target", () => {
    expect(conversionOutlineTone(25, 50)).toBe("bad");
    expect(conversionOutlineTone(10, 50)).toBe("bad");
    expect(conversionOutlineTone(0, 50)).toBe("bad");
  });

  it("returns none when rate or ideal target is missing", () => {
    expect(conversionOutlineTone(null, 50)).toBe("none");
    expect(conversionOutlineTone(40, null)).toBe("none");
    expect(conversionOutlineTone(40, 0)).toBe("none");
  });
});

describe("computeColumnConversions", () => {
  const cols: PipelineColumn<string>[] = [
    { id: "not_contacted", band: "start", kind: "fixed", label: "Not contacted yet" },
    { id: "contact", band: "contact", kind: "milestone", label: "Contact" },
    { id: "first_meeting", band: "first_meeting", kind: "milestone", label: "First meeting" },
    { id: "step-book", band: "first_meeting", kind: "step", label: "Book" },
    { id: "first_plan", band: "first_plan", kind: "milestone", label: "First plan" },
    { id: "not_now", band: "out", kind: "fixed", label: "Not now" },
  ];

  it("computes previous-column conversion rates even below MIN_SAMPLE (e.g. 2/5 = 40%) and grades against ideal", () => {
    const map = computeColumnConversions(
      cols,
      {
        contact: 5,
        first_meeting: 2,
        "step-book": 2,
        first_plan: 0,
      },
      { first_meeting: 50, first_plan: 50 },
    );

    expect(map.has("not_contacted")).toBe(false);
    expect(map.has("contact")).toBe(false);
    expect(map.has("not_now")).toBe(false);

    // 2 of 5 -> 40% against 50% ideal => light orange ("warn")
    expect(map.get("first_meeting")).toMatchObject({
      fromColumnId: "contact",
      fromCount: 5,
      toCount: 2,
      rate: 40,
      display: "40%",
      ideal: 50,
      tone: "warn",
    });

    // 2 of 2 -> 100% against sqrt(0.50)=71% hop ideal => "ideal" (no outline)
    expect(map.get("step-book")).toMatchObject({
      fromColumnId: "first_meeting",
      rate: 100,
      display: "100%",
      ideal: 71,
      tone: "ideal",
    });

    // 0 of 2 -> 0% against 71% hop ideal => red ("bad")
    expect(map.get("first_plan")).toMatchObject({
      fromColumnId: "step-book",
      rate: 0,
      display: "0%",
      ideal: 71,
      tone: "bad",
    });
  });
});
