/**
 * Renders every message the domain sends, to files you can open in a browser.
 *
 * Mail is the one thing you cannot check by reading the code: the only question that matters is
 * what it looks like in a client, and that is answered by looking. Run `node preview-emails.mjs`
 * and open the files it names.
 *
 * The confirmation below is written but NOT wired into the Worker. Sending it would mean mail
 * going to visitors rather than only to the inbox, which is a decision about what the product
 * says to people, not a code change — and it changes what the privacy wording has to cover.
 */
import { renderEmail } from "./email-template.js";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";

/**
 * The preview inlines the mark so it renders with no network at all — opened from disk, or in a
 * sandbox that blocks external hosts. Real mail keeps the hosted URL: Gmail and Outlook block data
 * URIs in <img>, and serve a hosted one once the reader allows images.
 */
const LOGO_INLINE =
  "data:image/png;base64," + readFileSync("../img/email-lockup.png").toString("base64");

const OUT = "preview";
mkdirSync(OUT, { recursive: true });

/** What lands in the inbox now. Values are a realistic request, including an awkward one. */
const notification = renderEmail({
  logoSrc: LOGO_INLINE,
  preheader: "Dana Reyes — Wisconsin",
  eyebrow: "Early access",
  heading: "Dana Reyes",
  lede: "A new request came in through the form on the site.",
  summary: {
    label: "Reply to",
    value: "dana@reyesinvestigations.com",
    note: "Replying to this message answers them directly — the reply-to is their address.",
  },
  sections: [
    {
      title: "What they told us",
      rows: [
        { label: "Licensed in", value: "Wisconsin" },
        { label: "Investigators in the shop", value: "Just me" },
        { label: "Case files kept in", value: "Dropbox folders and a spreadsheet" },
        { label: "Beta on live work", value: "Willing" },
      ],
    },
    { title: "Handling", rows: [{ label: "Added to the audience", value: "Yes" }] },
  ],
  footer: ["CaseWarden · FH Development Studio", "Sent by the early-access form on casewardenapp.com."],
});

/** Written, not enabled. See the note at the top of this file. */
const confirmation = renderEmail({
  logoSrc: LOGO_INLINE,
  preheader: "We'll write when there's a build worth your time.",
  eyebrow: "Early access",
  heading: "You're on the list.",
  lede: "Thanks for putting your name down. Here is what we have, and what happens next.",
  paragraphs: [
    "CaseWarden is case and evidence management for solo private investigators. It is still in development and is not on the App Store yet.",
    "You will hear from us when there is a build worth your time, and not before. That is likely to be one email, possibly two.",
  ],
  sections: [
    {
      title: "What you told us",
      rows: [
        { label: "Licensed in", value: "Wisconsin" },
        { label: "Investigators in the shop", value: "Just me" },
        { label: "Beta on live work", value: "Willing" },
      ],
    },
  ],
  footnote:
    "You are getting this because you asked for early access at casewardenapp.com. If that was not you, or you would rather not hear from us, reply and say so — that is enough.",
  links: [{ label: "casewardenapp.com", url: "https://casewardenapp.com/" }],
  footer: ["CaseWarden · FH Development Studio", "777 N Jefferson St, Suite 408 PMB 1261, Milwaukee, WI 53202"],
});

/** The whole kit in one message, so the parts can be judged together. */
const kit = renderEmail({
  logoSrc: LOGO_INLINE,
  preheader: "Every element the template can render.",
  eyebrow: "Template",
  heading: "Every element, in one message",
  lede: "An eyebrow, a headline, a lede, body copy, a tinted summary, grouped detail sections, a pill button, small print and a centred footer.",
  paragraphs: [
    "Body copy sits at fifteen pixels with generous leading, because mail is read in a narrow column and usually on a phone.",
    "There is one button. A second would be a design problem rather than a feature, so the template does not offer one.",
  ],
  summary: {
    label: "The one fact that matters",
    value: "Pulled out and tinted",
    note: "A total on a receipt, a name on a notification — whatever the reader came for.",
  },
  sections: [
    {
      title: "A titled section",
      rows: [
        { label: "Label left, value right", value: "Scannable" },
        { label: "Monospaced where it helps", value: "a1b2c3d4e5f6", mono: true },
      ],
    },
    {
      title: "Another section",
      rows: [
        { label: "A much longer label that will wrap on a narrow screen", value: "And a longer value beside it, so the two-column behaviour can be judged at width" },
        { label: "Last row", value: "No rule beneath it" },
      ],
    },
  ],
  cta: { label: "A single action", url: "https://casewardenapp.com/" },
  footnote: "Small print sits here, above the footer rule.",
  links: [
    { label: "casewardenapp.com", url: "https://casewardenapp.com/" },
    { label: "Contact", url: "mailto:hello@casewardenapp.com" },
  ],
  footer: ["CaseWarden · FH Development Studio", "777 N Jefferson St, Suite 408 PMB 1261, Milwaukee, WI 53202"],
});

for (const [name, mail] of Object.entries({ notification, confirmation, kit })) {
  writeFileSync(`${OUT}/${name}.html`, mail.html);
  writeFileSync(`${OUT}/${name}.txt`, mail.text);
  console.log(`${OUT}/${name}.html  (${mail.html.length} bytes)   ${OUT}/${name}.txt`);
}

/**
 * A double quote inside a style="..." value closes the attribute early and silently strips the
 * styling from every element it touches. It happened once, with the quoted font family names, and
 * cost an entire render before anyone noticed. Cheap to check, so it is checked.
 */
let bad = 0;
for (const [name, mail] of Object.entries({ notification, confirmation, kit })) {
  for (const m of mail.html.matchAll(/style="([^"]*)"([^\s>=\/]+)/g)) {
    console.error(`  ${name}: style attribute closes early near \u2014 ${m[2].slice(0, 40)}`);
    bad++;
  }
}
if (bad) {
  console.error(`\n${bad} malformed style attribute(s). Quote family names with apostrophes.`);
  process.exit(1);
}
/**
 * The scale, enforced. Six sizes crept in on the first pass, two of them on no scale at all, and
 * the result read as disjointed. 1px is the hidden preheader; 26px is the mobile headline.
 */
const ALLOWED = new Set(["1px", "13px", "15px", "17px", "22px"]);
const offScale = new Set();
for (const mail of [notification, confirmation, kit]) {
  for (const m of mail.html.matchAll(/font-size:\s*([0-9]+px)/g)) {
    if (!ALLOWED.has(m[1])) offScale.add(m[1]);
  }
}
if (offScale.size) {
  console.error(`off-scale font sizes: ${[...offScale].join(", ")}. Use the T scale in email-template.js.`);
  process.exit(1);
}
console.log("style attributes well-formed; type scale holds");
