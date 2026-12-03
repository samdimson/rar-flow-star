import { describe, expect, it } from "vitest";
import { canSignRoofingContract } from "./roofing-contract";
import { DOCUMENT_CATEGORIES, displayCode, TASK_BY_CODE, workflowCatalog } from "./workflow";
import { workflowError } from "./workflow-rpc";

describe("Phase 1 workflow rules", () => {
  it("RAR-43: 7.3 closes the deal but continues to 8.1", () => {
    const task = workflowCatalog().find((row) => row.code === "7.3");
    expect(task?.closes_deal).toBe(true);
    expect(task?.terminal).toBe(false);
    expect(task?.next_codes).toEqual(["8.1"]);
  });
  it.each(["8.1", "8.2", "8.3"])("RAR-09: %s preserves won status", (code) => {
    expect(TASK_BY_CODE[code]?.setStatus).toBe("won");
  });
  it("RAR-17: 5.4 permit follow-up belongs to production", () => {
    const task = workflowCatalog().find((row) => row.code === "5.4");
    expect(task?.followups[0]?.assignee_role).toBe("production_manager");
    expect(task?.followups[0]?.kind).toBe("permit");
  });
  it("RAR-17: closeout goes to office; reconciliation to owner", () => {
    const catalog = workflowCatalog();
    expect(catalog.find((row) => row.code === "7.1")?.followups[0]?.assignee_role).toBe("office_admin");
    expect(catalog.find((row) => row.code === "7.2")?.followups[0]?.assignee_role).toBe("owner_manager");
  });
  it("RAR-13: no workflow task creates legacy commissions", () => {
    expect(workflowCatalog().flatMap((row) => row.ensure_kinds)).not.toContain("commission");
  });
  it("RAR-28: inspection scheduled is displayed as stage 2 / 2.0", () => {
    const task = workflowCatalog().find((row) => row.code === "1.3");
    expect(task?.display_stage_id).toBe(2);
    expect(task?.display_code).toBe("2.0");
  });
  it("RAR-02: structured server requirements produce actionable errors", () => {
    expect(workflowError({ message: "Missing required information", details: '["adjuster_meeting_at"]' }).message)
      .toBe("Missing required information: Adjuster meeting date/time.");
  });
});
describe("Phase 2–7 workflow rules", () => {
  const catalog = workflowCatalog();
  const req = (code: string) => catalog.find((row) => row.code === code)?.required_fields ?? [];
  it("RAR-31: entering 5.1 needs an internal estimate", () => {
    expect(req("5.1")).toContain("internal_estimate");
  });
  it("RAR-11: entering 5.3 needs the rescission period cleared", () => {
    expect(req("5.3")).toContain("rescission_cleared");
  });
  it("RAR-19: closeout gates — COC + invoice at 7.1, depreciation at 7.2, paid invoice at 7.3", () => {
    expect(req("7.1")).toEqual(expect.arrayContaining(["coc_issued", "invoice_issued"]));
    expect(req("7.2")).toContain("depreciation_released");
    expect(req("7.3")).toContain("invoice_paid");
  });
  it("RAR-31: 4.1 also queues an internal-estimate task for the owner", () => {
    const followups = catalog.find((row) => row.code === "4.1")?.followups ?? [];
    expect(followups.find((f) => f.title === "Internal estimate needed")?.assignee_role).toBe("owner_manager");
  });
  it("RAR-41: 1.3 displays as 2.0", () => {
    expect(displayCode("1.3")).toBe("2.0");
    expect(displayCode("5.2")).toBe("5.2");
  });
  it("RAR-39: only one Certificate of Completion category is offered", () => {
    expect(DOCUMENT_CATEGORIES.filter((c) => c.label === "Certificate of Completion")).toHaveLength(1);
  });
  it("RAR-04: contract can be signed at 4.1/4.2; only managers re-sign at 5.1", () => {
    expect(canSignRoofingContract("4.1")).toBe(true);
    expect(canSignRoofingContract("4.2")).toBe(true);
    expect(canSignRoofingContract("5.1")).toBe(false);
    expect(canSignRoofingContract("5.1", true)).toBe(true);
    expect(canSignRoofingContract("3.4", true)).toBe(false);
  });
});
