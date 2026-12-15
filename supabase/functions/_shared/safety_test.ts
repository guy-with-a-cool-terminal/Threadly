// Run with: deno test supabase/functions/_shared/
import { strict as assert } from "node:assert";
import { analyzeEmail, type AuthResults, judgeHistory, parseAddress, parseAuthResults, parseRawHeaders, type SafetyInput } from "./safety.ts";

const PASS: AuthResults = { spf: "pass", dkim: "pass", dmarc: "pass", aligned: true };
const FAIL: AuthResults = { spf: "pass", dkim: "none", dmarc: "fail", aligned: false };

function check(over: Partial<SafetyInput>) {
  return analyzeEmail({
    from: "Jane <jane@acme.com>", replyTo: [], subject: "Hello", text: "Hi, are we still on for Tuesday?", html: null,
    attachmentNames: [], ownDomain: "cnbcode.com", auth: PASS, knownContact: false, domainAgeDays: 4000, ...over,
  });
}
const codes = (over: Partial<SafetyInput>) => check(over).reasons.map((r) => r.code);

const FUNDING_SCAM = `LOAN FUNDING / FINANCING OFFER ( Ranges from $ 10 Million USD to $10 Billion USD and above) for your project
Attn: Sir/Madam,
I am contacting you with a keen interest to consider a possible collaboration through investments in viable projects.
I am solely responsible for investing a client's funds through a diversified investment strategy.
He will be willing to go on an Investment/Loan Funding Program with you in any viable project initiative.`;

Deno.test("funding offer is a likely scam even from a verified sender", () => {
  assert.equal(check({ from: "info@investing.com", subject: "Offer", text: FUNDING_SCAM }).verdict, "likely_scam");
});

Deno.test("ordinary mail is ok", () => {
  assert.deepEqual(check({}), { verdict: "ok", score: 0, reasons: [] });
  assert.equal(check({ auth: { spf: "pass", dkim: "none", dmarc: "none", aligned: false } }).verdict, "ok");
  assert.equal(check({ auth: null, domainAgeDays: null }).verdict, "ok");
});

Deno.test("legitimate look-alikes of scam traits stay ok", () => {
  // Contact form on our own site, and one relayed by a form service.
  assert.equal(check({ from: "Site <forms@cnbcode.com>", replyTo: ["lead@gmail.com"] }).verdict, "ok");
  assert.equal(check({ from: "Forms <noreply@formspree.io>", replyTo: ["lead@gmail.com"] }).verdict, "ok");
  // Newsletter with click tracking.
  assert.equal(check({ html: '<a href="https://click.mailer.net/x">www.acme.com</a>', text: null }).verdict, "ok");
  // Real service notice.
  assert.equal(check({ from: "PayPal <service@paypal.com>", text: "Please confirm your account." }).verdict, "ok");
  assert.equal(check({ from: "Google <no-reply@accounts.google.com>" }).verdict, "ok");
});

Deno.test("quoted scam text in a reply is ignored", () => {
  const quoted = FUNDING_SCAM.split("\n").map((l) => `> ${l}`).join("\n");
  assert.equal(check({ text: `This is a scam, ignore it.\n\nOn Mon, 1 Dec 2026, Bob wrote:\n${quoted}` }).verdict, "ok");
});

Deno.test("spoofing", () => {
  assert.equal(check({ auth: FAIL }).verdict, "suspicious");
  assert.equal(check({ from: "CEO <boss@cnbcode.com>", auth: FAIL }).verdict, "likely_scam");
  assert.ok(codes({ fromHeaderCount: 2 }).includes("multiple_from"));
  assert.ok(codes({ from: '"ceo@cnbcode.com" <x@evil.com>' }).includes("name_shows_other_address"));
});

Deno.test("imitated names and domains", () => {
  for (const d of ["cnbcode.co", "cnbc0de.com", "cnb-code.com", "cnbcdoe.com", "paypa1.com", "rnicrosoft.com"]) {
    assert.ok(codes({ from: `x@${d}` }).includes("lookalike_domain"), d);
  }
  for (const d of ["mail.cnbcode.com", "paypal.co.uk", "acme.co.ke", "gmail.com"]) {
    assert.ok(!codes({ from: `x@${d}` }).includes("lookalike_domain"), d);
  }
  assert.ok(codes({ from: "M-PESA Support <help@acme.com>" }).includes("brand_mismatch"));
  assert.ok(codes({ from: "=?utf-8?B?UGF5UGFs?= <help@acme.com>" }).includes("brand_mismatch"));
});

Deno.test("links and attachments", () => {
  assert.ok(codes({ auth: FAIL, text: null, html: '<a href="http://evil.com/x">https://paypal.com/login</a>' }).includes("link_mismatch"));
  assert.ok(codes({ text: "See http://192.168.4.5/login" }).includes("link_ip"));
  assert.ok(codes({ attachmentNames: ["invoice.pdf.exe"] }).includes("dangerous_attachment"));
  assert.ok(codes({ attachmentNames: ["Login.HTML"] }).includes("webpage_attachment"));
  assert.deepEqual(codes({ attachmentNames: ["invoice.pdf", "photo.jpg", "noext", ""] }), []);
});

Deno.test("webcam blackmail", () => {
  assert.equal(check({ text: "I recorded you. Send $900 in Bitcoin." }).verdict, "likely_scam");
  assert.equal(check({ text: "Our Bitcoin newsletter" }).verdict, "ok");
});

Deno.test("known contacts skip wording rules, except payment changes", () => {
  assert.equal(check({ knownContact: true, text: FUNDING_SCAM }).verdict, "ok");
  assert.equal(check({ knownContact: true, text: "Please use our new bank details below." }).verdict, "suspicious");
  // Being known means nothing if the address itself is faked.
  assert.equal(check({ knownContact: true, auth: FAIL, text: FUNDING_SCAM }).verdict, "likely_scam");
});

Deno.test("answering a flagged sender never makes them trusted", () => {
  const flagged = [{ thread_id: "t1", from_address: "Walsh <w@walshphiip.com>", reply_to_addresses: ["W <wtl@gmail.com>"] }];
  const judge = (address: string, answeredThreadIds: string[] = []) =>
    judgeHistory({ address, flagged, answeredThreadIds, wroteToThem: true });

  // Their next email, from any address, as a reply in that conversation.
  assert.deepEqual(judge("new@proton.me", ["t1"]), { knownContact: false, linkedToFlagged: true });
  // From the Reply-To address, even with no reply headers.
  assert.deepEqual(judge("wtl@gmail.com"), { knownContact: false, linkedToFlagged: true });
  // A fresh email from the flagged address: judged on its own, not trusted.
  assert.deepEqual(judge("w@walshphiip.com"), { knownContact: false, linkedToFlagged: false });
  // Everyone else is unaffected.
  assert.deepEqual(judge("jane@acme.com", ["t2"]), { knownContact: true, linkedToFlagged: false });

  const followUp = { from: "wtl@gmail.com", text: "Thank you for your reply. Here is the outline." };
  assert.equal(check({ ...followUp, ...judge("wtl@gmail.com") }).verdict, "suspicious");
  assert.equal(check({ ...followUp, ...judge("wtl@gmail.com"), text: FUNDING_SCAM }).verdict, "likely_scam");
});

Deno.test("new domains", () => {
  assert.equal(check({ domainAgeDays: 5 }).verdict, "suspicious");
  assert.equal(check({ domainAgeDays: 60 }).verdict, "ok");
});

const ses = (result: string, rest = "") =>
  parseRawHeaders(
    `Return-Path: <b@evil.com>\r\nX-SES-Spam-Verdict: PASS\r\nAuthentication-Results: amazonses.com;\r\n ${result}\r\n` +
      `X-SES-RECEIPT: abc\r\n${rest}From: a@acme.com\r\n\r\nbody`,
  );

Deno.test("auth results need the From domain to match", () => {
  const spoof = parseAuthResults(ses("spf=pass (x) client-ip=1.2.3.4; envelope-from=b@evil.com; dkim=pass header.i=@evil.com; dmarc=none header.from=acme.com;"), "acme.com");
  assert.deepEqual(spoof, { spf: "pass", dkim: "pass", dmarc: "none", aligned: false });
  const real = parseAuthResults(ses("spf=pass; envelope-from=b@evil.com; dkim=pass header.i=@evil.com; dkim=pass header.i=@mail.acme.com; dmarc=none;"), "acme.com");
  assert.equal(real?.aligned, true);
});

Deno.test("auth results written by the sender are ignored", () => {
  const forged = "Authentication-Results: amazonses.com; spf=pass; dkim=pass header.i=@acme.com; dmarc=pass\r\n";
  assert.equal(parseAuthResults(ses("spf=fail; dmarc=fail;", forged), "acme.com")?.dmarc, "fail");
  assert.equal(parseAuthResults(parseRawHeaders(`${forged}From: a@acme.com\r\n\r\n`), "acme.com"), null);
});

Deno.test("parseAddress", () => {
  assert.deepEqual(parseAddress('"Doe, J" <J@Acme.com>'), { name: "Doe, J", address: "j@acme.com", domain: "acme.com" });
  assert.equal(parseAddress("j@acme.com").domain, "acme.com");
});

Deno.test("long hostile input stays fast", () => {
  const start = performance.now();
  check({ text: "my client ".repeat(20000), html: "<a href=x ".repeat(20000) });
  check({ text: "account ".repeat(20000), html: "<style>".repeat(20000), auth: FAIL });
  check({ text: "\n \n".repeat(30000), html: "<".repeat(90000) + "1,".repeat(20000) });
  check({ text: "1,".repeat(40000), from: "a".repeat(90000) + "<".repeat(5000) });
  check({ text: "on " + "a ".repeat(60000) + "bitcoin ".repeat(5000), subject: " ".repeat(50000) });
  assert.ok(performance.now() - start < 2000, `${performance.now() - start}ms`);
});
