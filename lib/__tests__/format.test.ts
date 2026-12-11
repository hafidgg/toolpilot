import { describe, expect, it } from "vitest";
import { formatNumber } from "../format";

describe("formatNumber", () => {
  it("uses en-US grouping regardless of runtime locale", () => {
    expect(formatNumber(0)).toBe("0");
    expect(formatNumber(999)).toBe("999");
    expect(formatNumber(2200)).toBe("2,200");
    expect(formatNumber(63206)).toBe("63,206");
    expect(formatNumber(1234567)).toBe("1,234,567");
    expect(formatNumber(-1500)).toBe("-1,500");
  });
});
