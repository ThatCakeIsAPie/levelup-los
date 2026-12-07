import { describe, expect, it } from "vitest";
import { MIN_SAMPLE } from "@/data";
import { formatConversionRate } from "./stepConversions";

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
