import { REQUIRED_FIELD_LABELS, type RequiredField } from "./workflow";

type RpcError = { message: string; details?: string | null };

/** Preserve a structured missing-field list without exposing internal provider details. */
export function workflowError(error: RpcError) {
  let fields: string[] = [];
  if (error.details) {
    try {
      const detail: unknown = JSON.parse(error.details);
      if (Array.isArray(detail)) fields = detail.filter((value): value is string => typeof value === "string");
    } catch {
      // Non-JSON database details are not suitable as user-facing messages.
    }
  }
  const labels = fields.map((field) => REQUIRED_FIELD_LABELS[field as RequiredField] ?? field);
  return new Error(labels.length ? `${error.message}: ${labels.join(", ")}.` : error.message);
}