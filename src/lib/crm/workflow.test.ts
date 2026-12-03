import { describe, expect, it } from "vitest";
import { TASK_BY_CODE, workflowCatalog } from "./workflow";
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