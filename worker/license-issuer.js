/**
 * CaseWarden licence issuing.
 *
 * Stripe reports a completed checkout, this signs a licence and emails it. A separate Worker from
 * early-access.js on purpose: that one takes public form posts and this one holds the signing key,
 * and the two should not share a failure domain or a secret list. A bad deploy here must not stop
 * people signing up, and a bug there must not be anywhere near the key.
 *
 * Secrets (set in the dashboard under Settings > Variables, never in this file):
 *   STRIPE_WEBHOOK_SECRET  the signing secret of the webhook endpoint, "whsec_..."
 *   LICENSE_SIGNING_KEY    the Ed25519 private key, base64 PKCS#8, from
 *                          `swift run licensetool export-worker-key`. Cloudflare will not import a
 *                          raw Ed25519 key the way Node will, which is why it is PKCS#8.
 *   RESEND_API_KEY         a Resend key with sending rights
 *   NOTIFY_FROM            a verified sender on casewardenapp.com
 *   NOTIFY_BCC             optional blind copy, so one mailbox holds every licence issued
 *
 * Nothing in this file logs env. The realistic way a signing key escapes is not Cloudflare being
 * breached; it is a console.log written during a debugging session and left in. There are no log
 * statements here at all, which is the only version of that rule that survives contact with a bad
 * afternoon.
 */

import { renderEmail } from "./email-template.js";

/** Reject a webhook whose timestamp is older than this. Stripe's own guidance is five minutes. */
const TOLERANCE_SECONDS = 300;

/** How long a purchase covers new versions. Everything released inside it keeps working for good. */
const MAINTENANCE_MONTHS = 12;

const encoder = new TextEncoder();

function bytesFromBase64(b64) {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function base64FromBytes(bytes) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function hex(buffer) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Compares without leaking where the first difference is. */
function sameString(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// MARK: - Stripe

/**
 * Checks the Stripe-Signature header against the raw body.
 *
 * The raw body, not the parsed object: re-serialising JSON changes bytes and the signature is over
 * bytes. Returns true only if a v1 signature matches and the timestamp is recent, so a captured
 * webhook cannot be replayed next week to mint a second licence.
 */
export async function stripeSignatureIsValid(rawBody, header, secret, nowSeconds) {
  if (!header || !secret) return false;
  let timestamp = "";
  const candidates = [];
  for (const part of header.split(",")) {
    const [key, value] = part.split("=");
    if (key === "t") timestamp = value;
    if (key === "v1" && value) candidates.push(value);
  }
  if (!timestamp || candidates.length === 0) return false;

  const age = Math.abs(nowSeconds - Number(timestamp));
  if (!Number.isFinite(age) || age > TOLERANCE_SECONDS) return false;

  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const mac = hex(await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}.${rawBody}`)));
  return candidates.some((candidate) => sameString(candidate, mac));
}

/**
 * Pulls the three things a licence needs out of a checkout session.
 *
 * The practice name is read from several places because Stripe has moved it about and a payment
 * link's "collect business names" has not always landed in the same field. If none of them carries
 * it, the licensee's own name is used, which the licence renders as "whole practice" — the right
 * answer for a sole operator, and never a blank where a firm should be.
 */
export function detailsFrom(session) {
  const details = session.customer_details || {};
  const custom = Array.isArray(session.custom_fields) ? session.custom_fields : [];
  const fromCustom = custom
    .filter((f) => /business|practice|company|firm/i.test(f.key || ""))
    .map((f) => (f.text && f.text.value) || "")
    .find((v) => v);

  const licensee = (details.name || "").trim();
  const practice = (
    details.business_name || session.business_name || fromCustom || ""
  ).trim();

  return {
    licensee,
    email: (details.email || "").trim().toLowerCase(),
    practice: practice || licensee,
  };
}

// MARK: - The licence

function dayText(date) {
  return date.toISOString().slice(0, 10);
}

function addMonthsUTC(date, months) {
  const out = new Date(date.getTime());
  const targetDay = out.getUTCDate();
  out.setUTCMonth(out.getUTCMonth() + months);
  // Guards 31 January + 1 month, which JavaScript would roll into March.
  if (out.getUTCDate() !== targetDay) out.setUTCDate(0);
  return out;
}

/**
 * The exact bytes the signature covers.
 *
 * This has to match `LicenseFile.canonicalPayload` in CaseWardenCore byte for byte, because that is
 * what checks it. There is no way to share the code across Swift and a Worker, so the guard is a
 * test that signs here and verifies with the Swift tool; if these two ever drift, every licence
 * issued that week fails in the field and nobody finds out until a customer writes in.
 */
export function canonicalPayload({ id, licensee, practice, issued, maintenanceThrough }) {
  return [
    "CaseWarden License",
    `id: ${id}`,
    `licensee: ${licensee}`,
    `practice: ${practice}`,
    `issued: ${dayText(issued)}`,
    `maintenance-through: ${dayText(maintenanceThrough)}`,
    "",
  ].join("\n");
}

/**
 * A licence number tied to the payment that bought it, so support can go from one to the other
 * without a database. Deterministic, which also means a webhook Stripe retries produces exactly the
 * same licence rather than a second, different one.
 */
export function licenseIdFor(session, issued) {
  const tail = String(session.id || "").replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase();
  return `CW-${issued.getUTCFullYear()}-${tail || "000000"}`;
}

export async function signLicense(session, signingKeyBase64) {
  // The session's own creation time, not the clock: a retried webhook must not produce a licence
  // dated a day later than the first attempt.
  const issued = new Date((session.created || Math.floor(Date.now() / 1000)) * 1000);
  const { licensee, email, practice } = detailsFrom(session);
  const license = {
    id: licenseIdFor(session, issued),
    licensee,
    practice,
    issued,
    maintenanceThrough: addMonthsUTC(issued, MAINTENANCE_MONTHS),
  };

  const payload = canonicalPayload(license);
  const key = await importSigningKey(signingKeyBase64);
  const signature = await crypto.subtle.sign(key.algorithm, key.key, encoder.encode(payload));
  return { license, email, text: `${payload}signature: ${base64FromBytes(new Uint8Array(signature))}\n` };
}

/**
 * Cloudflare has shipped Ed25519 under two names: the standard "Ed25519" and the older
 * non-standard "NODE-ED25519". Try the standard one and fall back, so a runtime change in either
 * direction does not stop licences going out on a Saturday.
 */
async function importSigningKey(base64) {
  const bytes = bytesFromBase64(base64);
  try {
    return {
      algorithm: "Ed25519",
      key: await crypto.subtle.importKey("pkcs8", bytes, { name: "Ed25519" }, false, ["sign"]),
    };
  } catch {
    return {
      algorithm: "NODE-ED25519",
      key: await crypto.subtle.importKey(
        "pkcs8", bytes, { name: "NODE-ED25519", namedCurve: "NODE-ED25519" }, false, ["sign"]
      ),
    };
  }
}

// MARK: - Delivery

export function licenseEmail(license, text) {
  return renderEmail({
    preheader: "Your CaseWarden licence is below.",
    eyebrow: "CaseWarden",
    heading: "Your licence",
    lede: "Thank you. The licence file is attached, and the same text is below in case the attachment does not survive the trip.",
    sections: [
      {
        title: "What you bought",
        rows: [
          { label: "Licence", value: license.id },
          { label: "Licensed to", value: license.licensee },
          { label: "Practice", value: license.practice },
          { label: "Covers", value: "Every Mac in your practice" },
          { label: "New versions through", value: dayText(license.maintenanceThrough) },
        ],
      },
      {
        title: "Putting it in",
        rows: [
          { label: "1", value: "Open CaseWarden on your Mac." },
          { label: "2", value: "Choose CaseWarden \u203a Licence, then Enter Licence." },
          { label: "3", value: "Paste the text below, or drop the attached file on the window." },
        ],
      },
    ],
    paragraphs: [
      `Every version released up to ${dayText(license.maintenanceThrough)} keeps working permanently, whether or not you renew. Renewing moves that date forward; not renewing leaves you on the last version you paid for, with your case files untouched.`,
    ],
    footnote: text,
    footer: [
      "CaseWarden \u00b7 FH Development Studio",
      "Reply to this message if anything is wrong and we will sort it.",
    ],
  });
}

// MARK: - Entry point

export default {
  async fetch(request, env) {
    if (request.method !== "POST") return new Response("method", { status: 405 });

    const raw = await request.text();
    const valid = await stripeSignatureIsValid(
      raw,
      request.headers.get("stripe-signature"),
      env.STRIPE_WEBHOOK_SECRET,
      Math.floor(Date.now() / 1000)
    );
    // 400 rather than 403: an unverified body is indistinguishable from a malformed one, and
    // saying which would tell someone probing the endpoint whether they had the secret's shape
    // right.
    if (!valid) return new Response("signature", { status: 400 });

    let event;
    try { event = JSON.parse(raw); } catch { return new Response("json", { status: 400 }); }

    // Anything else is acknowledged and ignored. A 200 stops Stripe retrying an event this
    // endpoint was never going to act on.
    if (event.type !== "checkout.session.completed") return new Response("ignored", { status: 200 });

    const session = event.data && event.data.object;
    if (!session) return new Response("no session", { status: 200 });

    const { license, email, text } = await signLicense(session, env.LICENSE_SIGNING_KEY);
    if (!email) return new Response("no email", { status: 200 });

    const mail = licenseEmail(license, text);
    const message = {
      from: env.NOTIFY_FROM,
      to: [email],
      subject: `Your CaseWarden licence (${license.id})`,
      html: mail.html,
      text: mail.text,
      attachments: [{
        filename: "casewarden-license.txt",
        content: base64FromBytes(encoder.encode(text)),
      }],
    };

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(env.NOTIFY_BCC ? { ...message, bcc: [env.NOTIFY_BCC] } : message),
    });

    // A failed send returns 500 so Stripe retries. The licence is deterministic, so a retry
    // produces the identical file rather than a second, different licence.
    return new Response(response.ok ? "sent" : "send failed", { status: response.ok ? 200 : 500 });
  },
};
