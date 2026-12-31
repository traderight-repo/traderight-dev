import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ENTITIES[c]);

/**
 * Send a published Resend template (copy lives in Resend, not here). Throws after retries.
 * idempotencyKey makes retries safe: Resend sends at most one email per key within 24h.
 */
export async function sendTemplate(to: string, template: string, vars: Record<string, string>, idempotencyKey: string) {
  // templates insert variables as raw HTML; member-written names/requests/reasons must not become markup.
  // *_URL values are built by the app, and escaping them would show "&amp;" in plain-text versions.
  const variables = Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, k.endsWith("_URL") ? v : escapeHtml(v)]));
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

/** The `welcome` template, once per member after sign-up. Never throws: a failed send must not block sign-up. */
export async function sendWelcomeEmail(user: { id: string; email: string; name: string }): Promise<void> {
  if (user.email.endsWith("@traderight.test")) return; // e2e sign-ups: fake addresses bounce and hurt the sending domain
  const base = process.env.BETTER_AUTH_URL;
  try {
    const id = await sendTemplate(user.email, "welcome",
      { NAME: user.name.split(" ")[0], EXCHANGE_URL: `${base}/exchange`, LICENCE_URL: `${base}/licence` }, `welcome/${user.id}`);
    console.info("welcome email sent", id);
  } catch (e) {
    console.error("welcome email failed", user.id, e);
  }
}

export type MemberStatusEmail = "approved" | "declined" | "suspended" | "restored";

// deep links in status emails; BETTER_AUTH_URL is the app's absolute base (also builds VERIFY_URL/RESET_URL)
const STATUS_LINKS: Partial<Record<MemberStatusEmail, Record<string, string>>> = {
  approved: { APP_URL: "/exchange" },
  declined: { LICENCE_URL: "/licence" },
  restored: { APP_URL: "/sign-in" },
};

const STATUS_TEMPLATES: Record<MemberStatusEmail, string> = {
  approved: "licence-approved",
  declined: "licence-declined",
  suspended: "account-suspended",
  restored: "account-restored",
};

/**
 * Tell a member their status changed. Never throws: failures are logged, so a send can't undo an
 * admin decision. Call it after the decision is committed.
 * `at` identifies the decision: pass the stored decision timestamp so retries of the same decision
 * send once, while a later decision (e.g. a second decline) gets a new key and does send.
 */
export async function sendStatusEmail(
  user: { id: string; email: string; name: string },
  status: MemberStatusEmail,
  reason?: string,
  at: Date = new Date(),
): Promise<void> {
  const variables: Record<string, string> = { NAME: user.name };
  for (const [k, path] of Object.entries(STATUS_LINKS[status] ?? {})) variables[k] = `${process.env.BETTER_AUTH_URL}${path}`;
  // only these templates show a reason; an optional approve note stays internal
  if (reason && (status === "declined" || status === "suspended")) variables.REASON = reason;
  try {
    const id = await sendTemplate(user.email, STATUS_TEMPLATES[status], variables, `status/${user.id}/${status}/${at.getTime()}`);
    console.info("status email sent", status, id);
  } catch (e) {
    console.error("status email failed", status, user.id, e);
  }
}

export type ExchangeEmail =
  | "offer-received" | "offer-accepted" | "offer-closed" | "offer-reopened"
  | "exchange-confirm-requested" | "exchange-completed" | "exchange-cancelled" | "new-message";

/**
 * Exchange notifications; the template alias is `kind`. Never throws (an email failure must not undo an
 * accept). Callers pass offer-received {PRICE, REQUEST}, offer-accepted {REQUEST, BUYER}, offer-closed {REQUEST},
 * offer-reopened {REQUEST}, and exchange-confirm-requested / exchange-completed / exchange-cancelled {REQUEST, OTHER}
 * (OTHER = the other member's first name), and new-message {OTHER, REQUEST, MESSAGE}, with a key unique per event,
 * e.g. `offer-received/${offerId}`. Wherever REQUEST is passed, QUANTITY (the request's quantity, "1"–"999") is too.
 * Every kind also gets REQUEST_URL or THREAD_URL (added by notify() in lib/notifications.ts).
 */
export async function sendExchangeEmail(
  kind: ExchangeEmail,
  to: { id: string; email: string; name: string },
  vars: Record<string, string>,
  key: string,
): Promise<void> {
  const variables: Record<string, string> = { NAME: to.name, ...vars };
  if ((variables.REQUEST ?? "").length > 80) variables.REQUEST = variables.REQUEST.slice(0, 79) + "…";
  try {
    const id = await sendTemplate(to.email, kind, variables, key);
    console.info("exchange email sent", kind, id);
  } catch (e) {
    console.error("exchange email failed", kind, to.id, e);
  }
}
