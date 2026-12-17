/**
 * Affiant early access intake.
 *
 * The site is static on GitHub Pages and the apex is deliberately DNS-only in Cloudflare, not
 * proxied, because proxying broke certificate issuance. So a route on affiantapp.com cannot run a
 * Worker. This one is deployed on its own workers.dev address and the form posts to it across
 * origins, which is why the CORS allowance below is a single exact origin rather than "*".
 *
 * It does two things and no more: put the person in the Resend audience, and send the details to
 * the inbox so nothing depends on the audience call having worked.
 *
 * Secrets (set with `wrangler secret put`, or in the dashboard under Settings > Variables):
 *   RESEND_API_KEY       a Resend key with contacts and sending rights
 *   RESEND_AUDIENCE_ID   the audience the broadcasts address
 *   NOTIFY_TO            where the plain-text copy goes, e.g. hello@affiantapp.com
 *   NOTIFY_FROM          a verified sender on affiantapp.com
 */

const ALLOWED_ORIGIN = "https://affiantapp.com";
const MAX_BODY = 4096;

/** Field lengths a real answer never exceeds. Anything longer is a bot or a paste accident. */
const LIMITS = { name: 120, email: 254, state: 80, size: 40, now: 400 };

function cors(extra = {}) {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    ...extra,
  };
}

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: cors({ "Content-Type": "application/json" }),
  });
}

/** A string, trimmed, length-capped, with control characters removed so it cannot forge headers. */
function clean(value, max) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
}

/** Deliberately permissive: the only real test of an address is sending to it. */
function looksLikeEmail(s) {
  return /^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(s);
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors() });
    if (request.method !== "POST") return json(405, { ok: false, error: "method" });

    // Same-origin checks are not security, but they turn away the casual drive-by.
    const origin = request.headers.get("Origin");
    if (origin && origin !== ALLOWED_ORIGIN) return json(403, { ok: false, error: "origin" });

    const raw = await request.text();
    if (raw.length > MAX_BODY) return json(413, { ok: false, error: "too large" });

    let body;
    try { body = JSON.parse(raw); } catch { return json(400, { ok: false, error: "json" }); }

    // Honeypot. A human never sees this field, so anything in it is automated.
    // Answer 200 so the bot has nothing to learn from the difference.
    if (clean(body.company, 100)) return json(200, { ok: true });

    const name = clean(body.name, LIMITS.name);
    const email = clean(body.email, LIMITS.email).toLowerCase();
    if (!name || !looksLikeEmail(email)) return json(400, { ok: false, error: "name and email" });

    const state = clean(body.state, LIMITS.state);
    const size = clean(body.size, LIMITS.size);
    const now = clean(body.now, LIMITS.now);
    const beta = body.beta === true ? "yes" : "no";

    // Resend splits a contact into first and last; the form asks for one name.
    const space = name.indexOf(" ");
    const firstName = space > 0 ? name.slice(0, space) : name;
    const lastName = space > 0 ? name.slice(space + 1) : "";

    const auth = { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" };

    // 1. The audience. A duplicate is not an error worth surfacing: someone asking twice should
    //    not see a failure, and Resend treats the address as the key.
    let audienceOk = false;
    let audienceNote = "";
    try {
      const r = await fetch(`https://api.resend.com/audiences/${env.RESEND_AUDIENCE_ID}/contacts`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ email, first_name: firstName, last_name: lastName, unsubscribed: false }),
      });
      audienceOk = r.ok;
      if (!r.ok) audienceNote = `audience ${r.status}`;
    } catch (e) {
      audienceNote = `audience unreachable`;
    }

    // 2. The inbox copy. This is what makes the request survive a bad key or a renamed audience,
    //    and it carries the answers the audience has no field for.
    const lines = [
      `Name: ${name}`,
      `Email: ${email}`,
      `Licensed in: ${state || "—"}`,
      `Investigators in the shop: ${size || "—"}`,
      `Case files kept in: ${now || "—"}`,
      `Willing to run a beta on live work: ${beta}`,
      ``,
      `Added to the Resend audience: ${audienceOk ? "yes" : `no (${audienceNote})`}`,
    ].join("\n");

    let mailOk = false;
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: auth,
        body: JSON.stringify({
          from: env.NOTIFY_FROM,
          to: [env.NOTIFY_TO],
          reply_to: email,
          subject: `Affiant early access — ${name}`,
          text: lines,
        }),
      });
      mailOk = r.ok;
    } catch (e) { /* fall through to the response below */ }

    // Only claim success when the request reached a person or the list. If neither worked, say so,
    // and the page falls back to opening the request in the visitor's own mail client.
    if (!audienceOk && !mailOk) return json(502, { ok: false, error: "not recorded" });
    return json(200, { ok: true });
  },
};
