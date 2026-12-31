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

const PAGES = ["index.html", "verify/index.html", "support/index.html"];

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
    for (const phrase of BANNED) {
      if (line.toLowerCase().includes(phrase.toLowerCase())) {
        problems.push(`${page}:${i + 1} says “${phrase}”`);
      }
    }
  });
}

if (problems.length) {
  console.error("\nPublished copy makes a claim the project bans:\n");
  for (const p of problems) console.error("  " + p);
  console.error(`
These assert an evidentiary property the software cannot guarantee. Say what the
product does instead: it records, it hashes, it lets the other side check for
themselves.
`);
  process.exit(1);
}

console.log(`copy clean: ${PAGES.filter(existsSync).length} page(s) checked, ${BANNED.length} phrases`);
console.log("note: this reads text only. Screenshots are images — see scripts/recapture-screenshots.sh");
