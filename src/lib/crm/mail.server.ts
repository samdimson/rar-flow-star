/* eslint-disable @typescript-eslint/no-explicit-any */
/** One sender for every outbound email. Reads EMAIL_FROM and logs each attempt to email_log. */
export type MailAttachment = { filename: string; content: string };
export type MailInput = {
  to: string[];
  cc?: string[] | undefined;
  subject: string;
  text: string;
  html?: string | undefined;
  attachments?: MailAttachment[] | undefined;
  leadId?: string | null | undefined;
  kind: string;
  sentBy?: string | null | undefined;
};
export type MailResult = { ok: boolean; error?: string | undefined; providerId?: string | undefined };

export const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const textToHtml = (text: string) =>
  `<pre style="font-family:Arial,sans-serif;font-size:14px;white-space:pre-wrap;margin:0">${escapeHtml(text)}</pre>`;

async function log(rows: { recipient: string; status: string; provider_id?: string | null; error?: string | null }[], input: MailInput) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await (supabaseAdmin as any).from("email_log").insert(
      rows.map((row) => ({ ...row, lead_id: input.leadId ?? null, kind: input.kind, sent_by: input.sentBy ?? null })),
    );
  } catch (error) {
    console.error("email_log insert failed", error instanceof Error ? error.message : error);
  }
}

export async function sendMail(input: MailInput): Promise<MailResult> {
  const recipients = [...input.to, ...(input.cc ?? [])];
  const from = process.env["EMAIL_FROM"];
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const resendKey = process.env["RESEND_API_KEY"];
  let result: MailResult;
  if (!from) {
    result = { ok: false, error: "Email sender is not configured: add the EMAIL_FROM secret with an address on a domain verified in Resend." };
  } else if (!lovableKey || !resendKey) {
    result = { ok: false, error: "Email provider is not connected (Resend connection missing)." };
  } else if (input.to.length === 0) {
    result = { ok: false, error: "No recipient email address." };
  } else {
    try {
      const response = await fetch("https://connector-gateway.lovable.dev/resend/emails", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": resendKey },
        body: JSON.stringify({
          from,
          to: input.to,
          cc: input.cc?.length ? input.cc : undefined,
          subject: input.subject,
          text: input.text,
          html: input.html ?? textToHtml(input.text),
          attachments: input.attachments,
        }),
      });
      const body = await response.text();
      if (!response.ok) {
        console.error(`Email send failed [${response.status}] kind=${input.kind}`);
        result = { ok: false, error: `Email provider rejected the message [${response.status}]: ${body.slice(0, 300)}` };
      } else {
        let id: string | undefined;
        try { id = (JSON.parse(body) as { id?: string }).id; } catch { id = undefined; }
        result = { ok: true, providerId: id };
      }
    } catch (error) {
      result = { ok: false, error: error instanceof Error ? error.message : "Unknown send error" };
    }
  }
  // One row per send attempt; cc recipients are listed in the same row.
  await log(
    [
      {
        recipient: recipients.length
          ? input.to.join(", ") + (input.cc?.length ? ` (cc: ${input.cc.join(", ")})` : "")
          : "(none)",
        status: result.ok ? "sent" : "failed",
        provider_id: result.providerId ?? null,
        error: result.error ?? null,
      },
    ],
    input,
  );
  return result;
}
