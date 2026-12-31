/**
 * The house appearance for mail sent from casewardenapp.com.
 *
 * The layout follows the one Apple uses for receipts and account mail, because that pattern solves
 * the problems this mail has: a narrow column, a reader skimming on a phone, and a handful of
 * label/value facts that need to be legible at a glance. Concretely that means a white card on a
 * tinted ground, a large tight-tracked headline, label left and value right on one hairline-ruled
 * line, a tinted block for the one fact that matters most, a pill button, and a small centred
 * footer. The palette and tracking stay CaseWarden's, from the site's :root — Apple's structure,
 * not Apple's brand.
 *
 * Everything is tables and inline styles. Mail clients are a twenty-year-old rendering target: no
 * flexbox, no grid, no external stylesheet, and Outlook still runs Word's layout engine. The only
 * things in the <style> block are what cannot be inlined — dark mode and one breakpoint.
 *
 * The typeface leads with -apple-system, which resolves to San Francisco on Apple clients. The site
 * loads Inter as a web font; mail cannot rely on a font loading, so Inter sits late in the stack
 * for anyone who has it installed.
 *
 * There is no logo image. Images are blocked by default in most clients, so a logo arrives as a
 * grey box with alt text — worse than the wordmark it replaced. The mark here is set in type.
 *
 * SECURITY: every interpolated value passes through esc(). This module exists partly because the
 * notification mail used to be text/plain, where a visitor's name was inert. In HTML it is not:
 * an unescaped name is markup running in the reader's inbox.
 */

/** Light values follow the site's :root; dark follows its prefers-color-scheme block. */
const C = {
  brand: "#405CED",
  brandDark: "#7C91FF",
  ink: "#111827",
  inkDark: "#F3F4F8",
  muted: "#5B6475",
  mutedDark: "#A3ABBD",
  line: "#E3E6EE",
  lineDark: "#2C303B",
  paper: "#FFFFFF",
  paperDark: "#0B0C0F",
  mist: "#F4F5F9",
  mistDark: "#000000",
  tint: "#ECEFFE",
  tintDark: "#1D2446",
};

// Family names are quoted with APOSTROPHES, not double quotes. These stacks are interpolated into
// style="..." attributes, and a double quote inside one closes the attribute early — which silently
// strips the styling from every element it touches. CSS accepts either quote, so this is free.
const FONT =
  "-apple-system,BlinkMacSystemFont,'SF Pro Text','SF Pro Display','Segoe UI',Inter,'Helvetica Neue',Helvetica,Arial,sans-serif";
const MONO = "ui-monospace,'SF Mono',SFMono-Regular,Menlo,Consolas,'Liberation Mono','Courier New',monospace";

/**
 * Drawn by scripts/make-email-lockup.swift: the favicon's shield beside the wordmark in SF Pro
 * Rounded Bold, filled with Theme.gradient from the Mac app. It is a picture because the wordmark
 * has a gradient and mail cannot draw one on text — background-clip:text is dropped by Gmail,
 * Outlook and Yahoo alike.
 * A preview passes a data URI instead, so it renders with no network; mail keeps the hosted URL,
 * because the clients that matter block data URIs in <img> and serve a hosted one once the reader
 * allows images.
 */
const LOGO = "https://casewardenapp.com/img/email-lockup.png";
/** The lockup's size at 1x, from scripts/make-email-lockup.swift. The PNG is drawn at 3x. */
const LOGO_W = 268, LOGO_H = 50;

/**
 * Four steps. The site's :root carries six and says that a size not on the scale does not belong on
 * the page; mail is a narrower column than a web page and needs fewer still. An earlier draft of
 * this file used six, two of which were on no scale at all, and read as disjointed because it was.
 *
 * small   labels, eyebrow, section headings, footnotes, the footer
 * body    body copy, the lede, values, the button
 * lift    the wordmark and the summary figure \u2014 the two things set above body
 * display the headline, and nothing else
 *
 * There is no separate mobile headline size. Twenty-two sets fine at 320px, and a fifth size to
 * save two pixels is a bad trade.
 */
const T = { small: "13px", body: "15px", lift: "17px", display: "22px" };

/** Two tracking values, also the site's: tight for anything set large, normal for text. */
const TRACK = { tight: "-0.022em", text: "-0.012em" };

/** HTML-escape. Covers the five characters that can break out of text or an attribute. */
export function esc(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Only http(s) and mailto survive. Anything else — javascript:, data:, a bare string — becomes "#",
 * so a link target taken from input can never carry a scheme the reader's client will act on.
 */
function safeUrl(url) {
  const s = String(url == null ? "" : url).trim();
  return /^(https?:|mailto:)/i.test(s) ? esc(s) : "#";
}

/**
 * The hidden line a client shows beside the subject. Padded with zero-width joiners so the client
 * does not pull the body's first sentence in after it, which is the usual way preview text fails.
 */
function preheaderBlock(text) {
  if (!text) return "";
  return (
    `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;` +
    `font-size:1px;line-height:1px;color:${C.paper};opacity:0;">` +
    `${esc(text)}${"&#8204;&nbsp;".repeat(60)}</div>`
  );
}

/**
 * One receipt line: label left in grey, value right in ink. Right-alignment is the thing that makes
 * a column of facts scannable — the eye runs down the values, not the labels. Under the breakpoint
 * the pair stacks and the value returns to the left, because right-aligned text on a 320px screen
 * reads as a mistake.
 */
function rowBlock(label, value, mono, last) {
  const family = mono ? MONO : FONT;
  const border = last ? "none" : `1px solid ${C.line}`;
  return (
    `<tr>` +
    `<td class="cw-cell cw-label" style="padding:14px 0;border-bottom:${border};` +
    `font-family:${FONT};font-size:${T.small};line-height:1.45;color:${C.muted};` +
    `letter-spacing:${TRACK.text};width:40%;vertical-align:top;" valign="top">${esc(label)}</td>` +
    `<td class="cw-cell cw-value" align="right" style="padding:14px 0;border-bottom:${border};` +
    `font-family:${family};font-size:${T.body};line-height:1.45;color:${C.ink};` +
    `letter-spacing:${TRACK.text};text-align:right;vertical-align:top;" valign="top">${esc(value)}</td>` +
    `</tr>`
  );
}

/** A group of rows under a small heading, the way a receipt separates its parts. */
function sectionBlock({ title = "", rows = [] }, first) {
  if (!rows.length) return "";
  const heading = title
    ? `<p class="cw-ink" style="margin:${first ? "30px" : "34px"} 0 2px 0;font-family:${FONT};` +
      `font-size:${T.small};font-weight:600;letter-spacing:${TRACK.text};color:${C.ink};">${esc(title)}</p>`
    : `<div style="height:${first ? "26px" : "30px"};line-height:1px;font-size:0;">&nbsp;</div>`;
  return (
    heading +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" ` +
    `style="border-collapse:collapse;">` +
    rows.map((r, i) => rowBlock(r.label, r.value, r.mono, i === rows.length - 1)).join("") +
    `</table>`
  );
}

/**
 * The one fact worth pulling out of the list — a total on a receipt, the person's name on a
 * notification. Tinted rather than ruled, so it reads as a different kind of thing.
 */
function summaryBlock({ label = "", value = "", note = "" }) {
  if (!value) return "";
  return (
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" ` +
    `style="margin-top:30px;border-collapse:separate;"><tr>` +
    `<td class="cw-tint" style="background:${C.tint};border-radius:12px;padding:20px 22px;">` +
    (label
      ? `<p class="cw-muted" style="margin:0 0 5px 0;font-family:${FONT};font-size:${T.small};` +
        `font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:${C.muted};">` +
        `${esc(label)}</p>`
      : "") +
    `<p class="cw-ink" style="margin:0;font-family:${FONT};font-size:${T.lift};font-weight:600;` +
    `line-height:1.3;letter-spacing:${TRACK.tight};color:${C.ink};">${esc(value)}</p>` +
    (note
      ? `<p class="cw-muted" style="margin:6px 0 0 0;font-family:${FONT};font-size:${T.small};` +
        `line-height:1.5;color:${C.muted};">${esc(note)}</p>`
      : "") +
    `</td></tr></table>`
  );
}

/**
 * Render one email.
 *
 * Every field is optional except heading, so the same shell carries a two-line notice and a full
 * receipt without a second template.
 *
 *   preheader  the hidden preview line
 *   eyebrow    small grey label above the heading
 *   heading    the one line the reader actually reads
 *   lede       a sentence under the heading, set larger than body
 *   paragraphs array of body paragraphs
 *   summary    { label, value, note } — the tinted block; use it for the single key fact
 *   rows       array of { label, value, mono } — shorthand for one untitled section
 *   sections   array of { title, rows } for grouped facts
 *   cta        { label, url } — one pill button; a second is a design problem, not a feature
 *   footnote   small print above the footer rule
 *   footer     array of lines, centred
 *   links      array of { label, url } rendered as a centred row in the footer
 */
export function renderEmail({
  preheader = "",
  eyebrow = "",
  heading = "",
  lede = "",
  paragraphs = [],
  summary = null,
  rows = [],
  sections = [],
  cta = null,
  footnote = "",
  footer = [],
  links = [],
  logoSrc = LOGO,
} = {}) {
  const groups = [...(rows.length ? [{ title: "", rows }] : []), ...sections];

  const head =
    `<!doctype html>` +
    `<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">` +
    `<head>` +
    `<meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="x-apple-disable-message-reformatting">` +
    `<meta name="color-scheme" content="light dark">` +
    `<meta name="supported-color-schemes" content="light dark">` +
    `<title>${esc(heading)}</title>` +
    `<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch>` +
    `</o:OfficeDocumentSettings></xml><![endif]-->` +
    `<style>
      /* Dark mode. Best effort: Apple Mail and recent Outlook honour it, Gmail largely does not,
         and the light values stay legible either way. */
      @media (prefers-color-scheme: dark) {
        body, .cw-ground { background:${C.mistDark} !important; }
        .cw-paper { background:${C.paperDark} !important; }
        .cw-ink, .cw-ink * { color:${C.inkDark} !important; }
        .cw-muted, .cw-muted * { color:${C.mutedDark} !important; }
        .cw-rule  { border-color:${C.lineDark} !important; background:${C.lineDark} !important; }
        .cw-cell  { border-bottom-color:${C.lineDark} !important; }
        .cw-value { color:${C.inkDark} !important; }
        .cw-label { color:${C.mutedDark} !important; }
        .cw-tint  { background:${C.tintDark} !important; }
        .cw-brand, .cw-brand a { color:${C.brandDark} !important; }
        .cw-btn   { background:${C.brandDark} !important; }
        .cw-btn a { color:#0B0C0F !important; }
      }
      /* One breakpoint. Below it the margins tighten, the card squares off against the screen
         edge, and every label/value pair stacks left-aligned. */
      @media only screen and (max-width:620px) {
        .cw-card  { border-radius:0 !important; }
        .cw-pad   { padding-left:24px !important; padding-right:24px !important; }
        .cw-gutter{ padding-left:0 !important; padding-right:0 !important; }
        .cw-cell  { display:block !important; width:100% !important; text-align:left !important;
                    border-bottom:0 !important; padding:0 !important; }
        .cw-cell.cw-value { padding:1px 0 15px 0 !important;
                            border-bottom:1px solid ${C.line} !important; }
        .cw-cell.cw-label { padding-top:15px !important; }
      }
      body, table, td, p, h1, a, span { -webkit-font-smoothing:antialiased;
                                        -moz-osx-font-smoothing:grayscale; }
      body { font-family:${FONT}; }
      a { color:${C.brand}; text-decoration:none; }
    </style>` +
    `</head>`;

  // Centred wordmark over a hairline, the way an account email opens.
  // One picture, because the gradient on the wordmark cannot survive as text in mail. alt carries
  // the name: with images blocked — which is the default in most clients — the reader still sees
  // CaseWarden rather than an empty box. Width and height are set so the layout does not jump
  // while the image loads, and the file is drawn at 3x so it stays sharp on a retina screen.
  const header =
    `<tr><td class="cw-pad" align="center" style="padding:44px 48px 0 48px;">` +
    `<img src="${esc(logoSrc)}" width="${LOGO_W}" height="${LOGO_H}" alt="CaseWarden" ` +
    `style="display:block;margin:0 auto;width:${LOGO_W}px;height:${LOGO_H}px;border:0;` +
    `outline:none;text-decoration:none;">` +
    `</td></tr>` +
    `<tr><td class="cw-pad" style="padding:28px 48px 0 48px;">` +
    `<div class="cw-rule" style="height:1px;line-height:1px;font-size:0;background:${C.line};">&nbsp;</div>` +
    `</td></tr>`;

  const eyebrowBlock = eyebrow
    ? `<p class="cw-muted" style="margin:0 0 11px 0;font-family:${FONT};font-size:${T.small};` +
      `font-weight:600;letter-spacing:0.07em;text-transform:uppercase;color:${C.muted};">` +
      `${esc(eyebrow)}</p>`
    : "";

  // Large and tightly tracked. The headline is the only thing some readers will take in.
  const headingBlock = heading
    ? `<h1 class="cw-ink" style="margin:0;font-family:${FONT};font-size:${T.display};` +
      `font-weight:600;line-height:1.1;letter-spacing:${TRACK.tight};color:${C.ink};">` +
      `${esc(heading)}</h1>`
    : "";

  const ledeBlock = lede
    ? `<p class="cw-muted" style="margin:15px 0 0 0;font-family:${FONT};font-size:${T.body};` +
      `line-height:1.47;letter-spacing:${TRACK.text};color:${C.muted};">${esc(lede)}</p>`
    : "";

  const paraBlocks = paragraphs
    .map(
      (p) =>
        `<p class="cw-ink" style="margin:19px 0 0 0;font-family:${FONT};font-size:${T.body};` +
        `line-height:1.62;letter-spacing:${TRACK.text};color:${C.ink};">${esc(p)}</p>`
    )
    .join("");

  const summaryHtml = summary ? summaryBlock(summary) : "";
  const groupsHtml = groups.map((g, i) => sectionBlock(g, i === 0 && !summaryHtml)).join("");

  // A pill, which is what Apple uses now. Outlook ignores padding on <a>, so it gets a VML
  // rectangle with a high arcsize instead; both read from the same label and href.
  const ctaBlock =
    cta && cta.label
      ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" ` +
        `style="margin:34px auto 0 auto;"><tr><td class="cw-btn" bgcolor="${C.brand}" ` +
        `align="center" style="background:${C.brand};border-radius:980px;">` +
        `<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" ` +
        `href="${safeUrl(cta.url)}" style="height:46px;v-text-anchor:middle;width:250px;" ` +
        `arcsize="50%" stroke="f" fillcolor="${C.brand}"><w:anchorlock/>` +
        `<center style="color:#FFFFFF;font-family:${FONT};font-size:${T.body};font-weight:600;">` +
        `${esc(cta.label)}</center></v:roundrect><![endif]-->` +
        `<!--[if !mso]><!--><a href="${safeUrl(cta.url)}" ` +
        `style="display:inline-block;padding:13px 30px;font-family:${FONT};font-size:${T.body};` +
        `font-weight:600;letter-spacing:${TRACK.text};color:#FFFFFF;text-decoration:none;` +
        `border-radius:980px;">${esc(cta.label)}</a><!--<![endif]-->` +
        `</td></tr></table>`
      : "";

  const footnoteBlock = footnote
    ? `<p class="cw-muted" style="margin:30px 0 0 0;font-family:${FONT};font-size:${T.small};` +
      `line-height:1.55;color:${C.muted};">${esc(footnote)}</p>`
    : "";

  const linksBlock = links.length
    ? `<p class="cw-brand" style="margin:0 0 8px 0;font-family:${FONT};font-size:${T.small};` +
      `line-height:1.4;color:${C.brand};">` +
      links
        .map(
          (l) =>
            `<a href="${safeUrl(l.url)}" style="color:${C.brand};text-decoration:none;">` +
            `${esc(l.label)}</a>`
        )
        .join(`<span class="cw-muted" style="color:${C.muted};">&nbsp;&nbsp;·&nbsp;&nbsp;</span>`) +
      `</p>`
    : "";

  // Centred and small, the way account mail signs off.
  const footerBlock =
    footer.length || links.length
      ? `<tr><td class="cw-pad" style="padding:30px 48px 0 48px;">` +
        `<div class="cw-rule" style="height:1px;line-height:1px;font-size:0;background:${C.line};">&nbsp;</div>` +
        `</td></tr>` +
        `<tr><td class="cw-pad" align="center" style="padding:22px 48px 44px 48px;text-align:center;">` +
        linksBlock +
        footer
          .map(
            (line, i) =>
              `<p class="cw-muted" style="margin:${i ? "3px" : "0"} 0 0 0;font-family:${FONT};` +
              `font-size:${T.small};line-height:1.4;color:${C.muted};">${esc(line)}</p>`
          )
          .join("") +
        `</td></tr>`
      : "";

  const html =
    head +
    `<body class="cw-ground" style="margin:0;padding:0;background:${C.mist};font-family:${FONT};">` +
    preheaderBlock(preheader) +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" ` +
    `class="cw-ground" style="background:${C.mist};border-collapse:collapse;">` +
    `<tr><td class="cw-gutter" align="center" style="padding:40px 12px;">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" ` +
    `class="cw-paper cw-card" style="width:600px;max-width:600px;background:${C.paper};` +
    `border-radius:18px;border-collapse:separate;">` +
    header +
    `<tr><td class="cw-pad" style="padding:36px 48px 0 48px;">` +
    eyebrowBlock +
    headingBlock +
    ledeBlock +
    paraBlocks +
    summaryHtml +
    groupsHtml +
    ctaBlock +
    footnoteBlock +
    `</td></tr>` +
    (footerBlock || `<tr><td style="height:48px;line-height:1px;font-size:0;">&nbsp;</td></tr>`) +
    `</table></td></tr></table></body></html>`;

  return {
    html,
    text: renderText({ heading, lede, paragraphs, summary, rows, sections, cta, footnote, footer, links }),
  };
}

/**
 * The text/plain alternative. Not a courtesy: a message with no text part scores worse with spam
 * filters, and some clients and most screen-reader workflows prefer it. Width is 72 columns.
 */
export function renderText({
  heading = "",
  lede = "",
  paragraphs = [],
  summary = null,
  rows = [],
  sections = [],
  cta = null,
  footnote = "",
  footer = [],
  links = [],
} = {}) {
  const out = ["CaseWarden", ""];
  if (heading) out.push(heading, "=".repeat(Math.min(heading.length, 72)), "");
  if (lede) out.push(wrap(lede), "");
  for (const p of paragraphs) out.push(wrap(p), "");
  if (summary && summary.value) {
    out.push(summary.label ? `${summary.label}: ${summary.value}` : summary.value);
    if (summary.note) out.push(wrap(summary.note));
    out.push("");
  }
  for (const g of [...(rows.length ? [{ title: "", rows }] : []), ...sections]) {
    if (!g.rows || !g.rows.length) continue;
    if (g.title) out.push(g.title, "-".repeat(Math.min(g.title.length, 72)));
    const width = Math.max(...g.rows.map((r) => String(r.label).length));
    for (const r of g.rows) out.push(`${String(r.label).padEnd(width)}  ${r.value}`);
    out.push("");
  }
  if (cta && cta.label) out.push(`${cta.label}: ${cta.url}`, "");
  if (footnote) out.push(wrap(footnote), "");
  if (footer.length || links.length) {
    out.push("--");
    for (const l of links) out.push(`${l.label}: ${l.url}`);
    out.push(...footer);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/** Greedy wrap at 72 columns. Long unbreakable tokens (a URL) are left to overflow intact. */
function wrap(s, width = 72) {
  const words = String(s).split(/\s+/);
  const lines = [];
  let line = "";
  for (const w of words) {
    if (!line) line = w;
    else if (line.length + 1 + w.length <= width) line += " " + w;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  return lines.join("\n");
}
