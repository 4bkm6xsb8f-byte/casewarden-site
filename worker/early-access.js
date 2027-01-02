/**
 * CaseWarden early access intake.
 *
 * The site is static on GitHub Pages and the apex is deliberately DNS-only in Cloudflare, not
 * proxied, because proxying broke certificate issuance. So a route on casewardenapp.com cannot run a
 * Worker. This one is deployed on its own workers.dev address and the form posts to it across
 * origins, which is why the CORS allowance below is a single exact origin rather than "*".
 *
 * It does two things and no more: put the person in the Resend audience, and send the details to
 * the inbox so nothing depends on the audience call having worked.
 *
 * Secrets (set with `wrangler secret put`, or in the dashboard under Settings > Variables):
 *   RESEND_API_KEY       a Resend key with contacts and sending rights
 *   NOTIFY_TO            where the plain-text copy goes, e.g. hello@casewardenapp.com
 *   NOTIFY_FROM          a verified sender on casewardenapp.com
 *   NOTIFY_BCC           optional: an address that gets a blind copy of everything sent, so one
 *                        mailbox holds both halves of every exchange. A secret rather than a
 *                        literal here, because it is a personal address and this file is in a
 *                        repository.
 */

import { renderEmail } from "./email-template.js";

const ALLOWED_ORIGIN = "https://casewardenapp.com";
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
      const r = await fetch("https://api.resend.com/contacts", {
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
    // The house appearance does the escaping. Until this became HTML a visitor's name was inert
    // text; in markup it is not, which is why nothing below is interpolated by hand.
    const mail = renderEmail({
      preheader: `${name}${state ? ` \u2014 ${state}` : ""}`,
      eyebrow: "Early access",
      heading: name,
      lede: "A new request came in through the form on the site.",
      summary: {
        label: "Reply to",
        value: email,
        note: "Replying to this message answers them directly \u2014 the reply-to is their address.",
      },
      sections: [
        {
          title: "What they told us",
          rows: [
            { label: "Licensed in", value: state || "\u2014" },
            { label: "Investigators in the shop", value: size || "\u2014" },
            { label: "Case files kept in", value: now || "\u2014" },
            { label: "Beta on live work", value: beta === "yes" ? "Willing" : "Not willing" },
          ],
        },
        {
          title: "Handling",
          rows: [
            {
              label: "Added to the audience",
              value: audienceOk ? "Yes" : `No \u2014 ${audienceNote || "unknown"}`,
            },
          ],
        },
      ],
      footer: [
        "CaseWarden \u00b7 FH Development Studio",
        "Sent by the early-access form on casewardenapp.com.",
      ],
    });

    /** The only place that posts to Resend, so a blind copy cannot be added to one send and missed on another. */
    async function send(message) {
      try {
        const r = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: auth,
          body: JSON.stringify(env.NOTIFY_BCC ? { ...message, bcc: [env.NOTIFY_BCC] } : message),
        });
        return r.ok;
      } catch (e) {
        return false;
      }
    }

    const mailOk = await send({
      from: env.NOTIFY_FROM,
      to: [env.NOTIFY_TO],
      reply_to: email,
      subject: `CaseWarden early access — ${name}`,
      html: mail.html,
      text: mail.text,
    });

    // 3. The reply to the person who asked.
    //
    // Deliberately last, and deliberately not part of whether the request counts as recorded. A
    // signup that reached the inbox is recorded whether or not the courtesy reply went out; tying
    // the two together would mean a hiccup on this send told the visitor their request had failed,
    // and invited them to send it again.
    //
    // It claims nothing. The product is not released, so the mail says so, and it offers removal
    // by reply rather than an unsubscribe link for list machinery that does not exist.
    const reply = renderEmail({
      preheader: "We'll write when there's a build worth your time.",
      eyebrow: "Early access",
      heading: "You're on the list.",
      lede: "Thanks for putting your name down. Here is what we have, and what happens next.",
      paragraphs: [
        "CaseWarden is case and evidence management for solo private investigators. The Mac app is ready to download and run on live work; the iPhone and iPad companion is not on the App Store yet.",
        "You will hear from us when there is a build worth your time, and not before. That is likely to be one email, possibly two.",
      ],
      sections: [
        {
          title: "What you told us",
          rows: [
            { label: "Licensed in", value: state || "—" },
            { label: "Investigators in the shop", value: size || "—" },
            { label: "Beta on live work", value: beta === "yes" ? "Willing" : "Not willing" },
          ],
        },
      ],
      footnote:
        "You are getting this because you asked for early access at casewardenapp.com. If that was not you, or you would rather not hear from us, reply and say so — that is enough.",
      links: [{ label: "casewardenapp.com", url: "https://casewardenapp.com/" }],
      footer: [
        "CaseWarden \u00b7 FH Development Studio",
        "777 N Jefferson St, Suite 408 PMB 1261, Milwaukee, WI 53202",
      ],
    });
    await send({
      from: env.NOTIFY_FROM,
      to: [email],
      reply_to: env.NOTIFY_TO,
      subject: "You're on the CaseWarden early access list",
      html: reply.html,
      text: reply.text,
    });

    // Only claim success when the request reached a person or the list. If neither worked, say so,
    // and the page falls back to opening the request in the visitor's own mail client.
    if (!audienceOk && !mailOk) return json(502, { ok: false, error: "not recorded" });
    return json(200, { ok: true });
  },
};
