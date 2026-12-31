/**
 * Tests for licence issuing.
 *
 * The important one is testSwiftAcceptsALicenceSignedHere. Two separate implementations of the
 * canonical payload exist — one in Swift, which checks licences, and one here, which makes them —
 * and nothing in the type system connects them. If they drift, every licence issued goes out
 * looking fine and fails on the customer's Mac. So this signs one here and hands it to the real
 * Swift verifier.
 */

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import {
  canonicalPayload,
  detailsFrom,
  licenseIdFor,
  signLicense,
  stripeSignatureIsValid,
} from "./license-issuer.js";

const run = promisify(execFile);
const APP_REPO = join(process.env.HOME, "Developer", "CaseWarden");
const encoder = new TextEncoder();

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
  } catch (error) {
    failures.push(`${name}\n    ${error.message.split("\n").join("\n    ")}`);
  }
}

function base64FromBytes(bytes) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

async function throwawayKey() {
  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  return {
    pkcs8: base64FromBytes(new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey))),
    publicRaw: base64FromBytes(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey))),
  };
}

function session(overrides = {}) {
  return {
    id: "cs_test_a1b2c3d4e5f6",
    created: Date.UTC(2027, 0, 14, 9, 30) / 1000,
    customer_details: {
      name: "Sandra Okafor",
      email: "Sandra@Okafor-Investigations.com",
      business_name: "Okafor Investigations",
    },
    ...overrides,
  };
}

// MARK: - The cross-language guard

await test("testSwiftAcceptsALicenceSignedHere", async () => {
  const key = await throwawayKey();
  const { text } = await signLicense(session(), key.pkcs8);

  const dir = await mkdtemp(join(tmpdir(), "cw-cross-"));
  const file = join(dir, "license.txt");
  await writeFile(file, text, "utf8");
  try {
    const { stdout } = await run(
      "swift",
      ["run", "licensetool", "verify", "--file", file, "--public", key.publicRaw],
      { cwd: APP_REPO, timeout: 300000 }
    );
    assert.match(stdout, /^valid/m, `Swift refused a licence signed here:\n${stdout}`);
    assert.match(stdout, /Sandra Okafor/);
    assert.match(stdout, /Okafor Investigations/);
    assert.match(stdout, /maintenance through 2028-01-14/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

// MARK: - Canonical form

await test("testThePayloadIsExactlyTheSixLinesSwiftExpects", () => {
  const payload = canonicalPayload({
    id: "CW-2027-ABC123",
    licensee: "Sandra Okafor",
    practice: "Okafor Investigations",
    issued: new Date(Date.UTC(2027, 0, 14)),
    maintenanceThrough: new Date(Date.UTC(2028, 0, 14)),
  });
  assert.equal(
    payload,
    "CaseWarden License\n" +
      "id: CW-2027-ABC123\n" +
      "licensee: Sandra Okafor\n" +
      "practice: Okafor Investigations\n" +
      "issued: 2027-01-14\n" +
      "maintenance-through: 2028-01-14\n"
  );
});

// MARK: - Reading the session

await test("testThePracticeNameIsTakenFromTheBusinessNameField", () => {
  assert.equal(detailsFrom(session()).practice, "Okafor Investigations");
});

await test("testACustomFieldNamedForThePracticeIsAlsoAccepted", () => {
  const s = session({
    customer_details: { name: "Dan Reyes", email: "dan@example.com" },
    custom_fields: [{ key: "practiceName", text: { value: "Reyes Investigations" } }],
  });
  assert.equal(detailsFrom(s).practice, "Reyes Investigations");
});

// A sole operator who gave no firm must not get a licence with an empty practice line.
await test("testASoleOperatorFallsBackToTheirOwnName", () => {
  const s = session({ customer_details: { name: "Dan Reyes", email: "dan@example.com" } });
  assert.equal(detailsFrom(s).practice, "Dan Reyes");
});

await test("testTheEmailIsLowercasedSoDeliveryIsNotCaseSensitive", () => {
  assert.equal(detailsFrom(session()).email, "sandra@okafor-investigations.com");
});

// MARK: - Determinism

await test("testARetriedWebhookProducesTheIdenticalLicence", async () => {
  const key = await throwawayKey();
  const first = await signLicense(session(), key.pkcs8);
  const second = await signLicense(session(), key.pkcs8);
  assert.equal(first.text, second.text);
});

await test("testTheLicenceNumberPointsBackAtThePaymentThatBoughtIt", () => {
  const id = licenseIdFor(session(), new Date(Date.UTC(2027, 0, 14)));
  assert.equal(id, "CW-2027-D4E5F6");
});

// MARK: - Stripe signatures

const SECRET = "whsec_test_not_a_real_secret";
async function signedHeader(body, timestamp, secret = SECRET) {
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const mac = [...new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}.${body}`))
  )].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `t=${timestamp},v1=${mac}`;
}

await test("testAGenuineStripeSignaturePasses", async () => {
  const body = '{"type":"checkout.session.completed"}';
  const now = 1800000000;
  assert.equal(await stripeSignatureIsValid(body, await signedHeader(body, now), SECRET, now), true);
});

await test("testABodyChangedAfterSigningIsRefused", async () => {
  const now = 1800000000;
  const header = await signedHeader('{"amount":58800}', now);
  assert.equal(await stripeSignatureIsValid('{"amount":1}', header, SECRET, now), false);
});

await test("testASignatureFromTheWrongSecretIsRefused", async () => {
  const body = "{}";
  const now = 1800000000;
  const header = await signedHeader(body, now, "whsec_someone_elses");
  assert.equal(await stripeSignatureIsValid(body, header, SECRET, now), false);
});

// Without this, a webhook captured once could be replayed any time to mint another licence.
await test("testAnOldWebhookCannotBeReplayed", async () => {
  const body = "{}";
  const signedAt = 1800000000;
  const header = await signedHeader(body, signedAt);
  assert.equal(await stripeSignatureIsValid(body, header, SECRET, signedAt + 3600), false);
});

await test("testAMissingSignatureHeaderIsRefused", async () => {
  assert.equal(await stripeSignatureIsValid("{}", null, SECRET, 1800000000), false);
});

await test("testAMissingSecretRefusesRatherThanPasses", async () => {
  const now = 1800000000;
  assert.equal(await stripeSignatureIsValid("{}", await signedHeader("{}", now), "", now), false);
});

// MARK: - Report

if (failures.length) {
  console.error(`${failures.length} failed, ${passed} passed\n`);
  for (const f of failures) console.error(`  \u2717 ${f}\n`);
  process.exit(1);
}
console.log(`${passed} passed`);
