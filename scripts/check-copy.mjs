/**
 * Fails if published copy makes a claim the project bans.
 *
 * Run from the repository root:   node scripts/check-copy.mjs
 *
 * The app repository has had this check since 29 December, in
 * Tests/CaseWardenCoreTests/LegalWordingConsistencyTests.swift. It walks .swift and .html files in
 * THAT repository, which means it has never been able to see this one — and this one is the
 * marketing site, where an over-claim does the most damage because it is read by someone deciding
 * whether to trust the product.
 *
 * This exists because that gap was not theoretical. "Case files you can stand behind" was retired
 * from the app on 30 December and guarded there the same day. It stayed on this site, in three
 * screenshots, for twelve days.
 *
 * Which is the limit to state plainly: this reads text. The claim that survived longest was an
 * image, and no amount of grepping finds a sentence rendered into a JPEG. Scripts in this folder
 * regenerate those screenshots; running them after a wording change is the only guard there is.
 */
import { readFileSync, existsSync } from "node:fs";

/** Phrases, not words: "NIST" alone matches ordinary prose. Kept in step with the app's list. */
const BANNED = [
  "forensically sound", "court-admissible", "court admissible",
  "NIST-compliant", "NIST compliant", "SWGDE-certified", "SWGDE certified",
  "unbroken chain", "tamper-proof", "tamper proof", "unbreakable",
  "military-grade", "military grade", "stand behind", "guaranteed admissible",
];

/**
 * Prices and models this site has published and no longer sells.
 *
 * A ship-check on 1 January 2027 found every document in both repositories still describing $39 and
 * $79 a month with seat caps, two pricing generations after that stopped being true — and the $588
 * a year that replaced it was never written down anywhere at all. Wording drifts quietly; a list
 * catches it the next time anyone runs the guard, which is cheaper than an audit.
 */
const SUPERSEDED = [
  "$588", "$39 a month", "$79 a month", "$39 and $79",
  "up to three investigators", "up to ten investigators",
  "twelve months of subscription",
];

const PAGES = ["index.html", "verify/index.html", "support/index.html", "privacy/index.html"];

/** Strip script and style so a code comment is not read as a claim to the public. */
function visibleText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
}

const problems = [];
for (const page of PAGES) {
  if (!existsSync(page)) continue;
  const lines = visibleText(readFileSync(page, "utf8")).split("\n");
  lines.forEach((line, i) => {
    for (const phrase of [...BANNED, ...SUPERSEDED]) {
      if (line.toLowerCase().includes(phrase.toLowerCase())) {
        problems.push(`${page}:${i + 1} says “${phrase}”`);
      }
    }
  });
}

if (problems.length) {
  console.error("\nPublished copy says something the project does not stand behind:\n");
  for (const p of problems) console.error("  " + p);
  console.error(`
A banned phrase asserts an evidentiary property the software cannot guarantee. Say
what the product does instead: it records, it hashes, it lets the other side check
for themselves.

A superseded price or model is simply no longer true, and a visitor has no way to
know that. Update the copy, or retire the entry from SUPERSEDED if it has come back.
`);
  process.exit(1);
}

console.log(`copy clean: ${PAGES.filter(existsSync).length} page(s) checked, ${BANNED.length + SUPERSEDED.length} phrases`);
console.log("note: this reads text only. Screenshots are images — see scripts/recapture-screenshots.sh");
