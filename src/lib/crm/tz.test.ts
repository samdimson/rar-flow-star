import { describe, expect, it } from "vitest";
import { centralDateToTimestamp, formatDateOnly, toCentralDate } from "./tz";

describe("Central time helpers (RAR-26)", () => {
  it("7:30 PM Central on Nov 25 stays Nov 25", () => {
    expect(toCentralDate("2026-11-26T01:30:00Z")).toBe("2026-11-25");
  });
  it("a date-only 12/05 shows as Dec 5 regardless of browser zone", () => {
    expect(formatDateOnly("2026-12-05")).toBe("Dec 5, 2026");
  });
  it("09:00 Central on Dec 5 is 15:00 UTC (CST)", () => {
    expect(centralDateToTimestamp("2026-12-05", "09:00")).toBe("2026-12-05T15:00:00.000Z");
  });
});
