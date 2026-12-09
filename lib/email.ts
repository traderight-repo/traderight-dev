import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

/**
 * Send a published Resend template (copy lives in Resend, not here). Throws after retries.
 * idempotencyKey makes retries safe: Resend sends at most one email per key within 24h.
 */
export async function sendTemplate(to: string, template: string, variables: Record<string, string>, idempotencyKey: string) {
  for (let attempt = 1; ; attempt++) {
    const { data, error } = await resend.emails.send(
      { from: process.env.EMAIL_FROM!, to, template: { id: template, variables } },
      { idempotencyKey },
    );
    if (!error) return data!.id;
    // retry only network/429/5xx; other 4xx are our bug and won't fix themselves
    const retryable = error.statusCode == null || error.statusCode === 429 || error.statusCode >= 500;
    if (!retryable || attempt === 3) throw new Error(`Resend ${template} failed: ${error.message}`);
    await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
  }
}
