// Scam/phishing rules for inbound mail. Pure: no network, no database, so
// every rule is testable (safety_test.ts). The parts that need I/O (raw
// headers, domain age, known contacts) live in safetyCheck.ts.
//
// Each signal adds points. One strong signal (3) is enough to say "be
// careful"; "likely scam" needs several to agree. The result is advice
// shown to the reader, never a reason to drop or hide mail.

import { getDomain, getDomainWithoutSuffix } from "npm:tldts@7.0.19";

export type Verdict = "ok" | "suspicious" | "likely_scam";
export interface Reason {
  code: string;
  text: string;
}
export interface AuthResults {
  spf: string | null;
  dkim: string | null;
  dmarc: string | null;
  // True when the visible From domain itself was authenticated. A bare
  // spf=pass or dkim=pass is not enough: it can be for the attacker's own
  // domain while From shows someone else's.
  aligned: boolean;
}
export interface SafetyInput {
  from: string;
  fromHeaderCount?: number;
  replyTo: string[];
  subject: string | null;
  text: string | null;
  html: string | null;
  attachmentNames: string[];
  ownDomain: string;
  auth: AuthResults | null;
  spamVerdict?: string | null;
  virusVerdict?: string | null;
  // The mailbox has written to this address before, or this is a reply to
  // something it sent.
  knownContact: boolean;
  // Continues a conversation in which an earlier email was flagged.
  linkedToFlagged?: boolean;
  domainAgeDays: number | null;
}
export interface SafetyResult {
  verdict: Verdict;
  score: number;
  reasons: Reason[];
}

const SUSPICIOUS_AT = 3;
const LIKELY_SCAM_AT = 6;
// Mail is attacker-written, so no pattern here may take more than roughly
// linear time: inputs are capped, whitespace is collapsed before matching,
// and repeats are bounded. The last test in safety_test.ts guards this.
const MAX_SCAN_CHARS = 50_000;

const FREEMAIL = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "ymail.com", "rocketmail.com", "outlook.com", "hotmail.com",
  "live.com", "msn.com", "aol.com", "icloud.com", "me.com", "proton.me", "protonmail.com", "gmx.com",
  "gmx.net", "mail.com", "mail.ru", "yandex.com", "yandex.ru", "zohomail.com", "tutanota.com", "consultant.com",
]);

// Names scammers borrow most, with the domain labels that really belong to
// them (the part before .com, .co.ke and so on).
const BRANDS: { name: string; pattern: RegExp; labels: string[] }[] = [
  { name: "M-PESA", pattern: /\bm-?pesa\b/i, labels: ["safaricom", "mpesa", "m-pesa", "vodacom", "vodafone"] },
  { name: "Safaricom", pattern: /\bsafaricom\b/i, labels: ["safaricom"] },
  { name: "KRA", pattern: /\bkra\b|kenya revenue/i, labels: ["kra"] },
  { name: "PayPal", pattern: /\bpaypal\b/i, labels: ["paypal"] },
  { name: "Microsoft", pattern: /\bmicrosoft\b|\boffice ?365\b/i, labels: ["microsoft", "microsoftonline", "office", "outlook", "office365"] },
  { name: "Google", pattern: /\bgoogle\b/i, labels: ["google", "youtube"] },
  { name: "Netflix", pattern: /\bnetflix\b/i, labels: ["netflix"] },
  { name: "DHL", pattern: /\bdhl\b/i, labels: ["dhl"] },
  { name: "FedEx", pattern: /\bfedex\b/i, labels: ["fedex"] },
  { name: "Facebook", pattern: /\bfacebook\b/i, labels: ["facebook", "facebookmail", "meta"] },
];

const DANGEROUS_EXT = new Set([
  "exe", "scr", "com", "pif", "js", "jse", "vbs", "vbe", "wsf", "bat", "cmd", "ps1", "lnk", "hta", "jar", "msi",
  "iso", "img", "vhd", "apk", "reg", "cpl",
]);
const WEBPAGE_EXT = new Set(["html", "htm", "shtml", "svg", "xhtml"]);
const MACRO_EXT = new Set(["docm", "xlsm", "pptm", "dotm", "xlam"]);

// Wording rules. "always" ones still apply to known contacts, because a
// hijacked real account is exactly how changed-bank-details fraud works.
const WORDING: { code: string; points: number; pattern: RegExp; alsoNeeds?: RegExp; text: string; always?: boolean }[] = [
  {
    code: "funding_offer",
    points: 3,
    pattern:
      /\b(loan|investment|project|business)\s*(?:\/\s*\w+\s*)?(funding|financing)\s*(?:\/\s*\w+\s*)?(offer|program)|\bfunding\s*\/\s*financing offer/i,
    text: "Offers funding or a loan out of the blue, a common opening for advance-fee fraud.",
  },
  {
    code: "client_funds",
    points: 2,
    pattern: /\binvest(?:ing)?\s+(?:a|my|our|his|her|the)\s+clients?['’]?s?\s+(?:funds?|money|capital)|\bmy client['’]?s?\b.{0,80}\binvest/is,
    text: "Claims to be investing money for an unnamed client.",
  },
  {
    code: "unexpected_fortune",
    points: 4,
    pattern:
      /\bnext of kin\b|\b(?:unclaimed|abandoned|dormant)\s+(?:funds?|accounts?|inheritance)|\b(?:late|deceased)\s+(?:client|customer|husband)\b|\byou(?:r email)? (?:have|has) (?:won|been selected to receive)\b|\blottery (?:winner|winning)/i,
    text: "Promises an inheritance, prize or unclaimed money.",
  },
  {
    code: "huge_sum",
    points: 1,
    pattern: /(?:\$|€|£|\busd|\beur|\bgbp)\s?\d[\d.,]{0,20}\s*(?:million|billion)\b|\b\d[\d.,]{0,20}\s*(?:million|billion)\s*(?:us\s*)?(?:usd|dollars?|euros?|pounds?)/i,
    text: "Mentions a very large sum of money.",
  },
  {
    code: "generic_greeting",
    points: 1,
    pattern: /\b(?:attn|attention|dear)\s*:?\s*(?:sir\s*\/\s*mad(?:a|e)m|beneficiary|friend|email (?:user|owner)|account (?:user|owner|holder))/i,
    text: "Uses a mass-mail greeting instead of your name.",
  },
  {
    code: "upfront_fee",
    points: 2,
    pattern: /\b(?:processing|transfer|clearance|activation|release|facilitation)\s+fees?\b/i,
    text: "Mentions a fee to pay before something is released.",
  },
  {
    code: "account_threat",
    points: 2,
    pattern:
      /\b(?:account|mailbox|email)\b.{0,60}\b(?:will be|has been|is)\s+(?:suspended|deactivated|closed|terminated|locked|disabled)|\b(?:mailbox|storage)\b.{0,40}\b(?:quota|is (?:almost )?full)|\bpassword\b.{0,40}\bexpir/is,
    text: "Warns that an account or password is about to stop working.",
  },
  {
    code: "credential_request",
    points: 2,
    pattern: /\b(?:verify|validate|confirm|re-?activate|update)\s+(?:your\s+)(?:\w+\s+)?(?:account|mailbox|password|identity|login|credentials|pin)\b/i,
    text: "Asks you to verify or confirm account details.",
  },
  {
    code: "bank_change",
    points: 3,
    pattern:
      /\b(?:new|updated|changed?|change of|different)\s+(?:our\s+)?(?:bank(?:ing)?|payment|account|till|paybill)\s+(?:details|information|account|number)\b/i,
    text: "Talks about new payment or bank details. Confirm by phone, on a number you already have, before paying.",
    always: true,
  },
  {
    code: "gift_cards",
    points: 3,
    pattern: /\b(?:buy|purchase|get|need|send)\b.{0,60}\bgift ?cards?\b/is,
    text: "Asks for gift cards, which scammers use because they can't be traced.",
    always: true,
  },
  {
    code: "blackmail",
    points: 6,
    pattern: /\b(?:bitcoin|btc)\b/i,
    alsoNeeds: /\b(?:webcam|recorded you|your camera|compromising|video of you)\b/i,
    text: "Matches the fake webcam blackmail script. These are sent in bulk and almost never based on a real recording.",
  },
  {
    code: "secrecy",
    points: 1,
    pattern: /\bstrictly confidential\b|\bkeep this (?:confidential|between us|a secret|private)\b/i,
    text: "Asks you to keep it secret.",
  },
];

// --- address and header parsing -------------------------------------------

// Decodes "=?utf-8?B?...?=" display names, which would otherwise hide the
// words we look for.
export function decodeWords(value: string): string {
  return value
    .replace(/(\?=)\s+(?==\?)/g, "$1")
    .replace(/=\?([^?\s]+)\?([bq])\?([^?]*)\?=/gi, (whole, charset: string, enc: string, data: string) => {
      try {
        const binary = enc.toLowerCase() === "b"
          ? atob(data)
          : data.replace(/_/g, " ").replace(/=([0-9a-f]{2})/gi, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));
        return new TextDecoder(charset.split("*")[0]).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
      } catch {
        return whole;
      }
    });
}

export function parseAddress(value: string): { name: string; address: string; domain: string } {
  value = value.slice(0, 1000);
  const angled = value.match(/^(.*)<([^<>]*)>[^<>]*$/s);
  const address = (angled ? angled[2] : value).trim().toLowerCase();
  const name = angled ? decodeWords(angled[1]).trim().replace(/^"|"$/g, "").trim() : "";
  return { name, address, domain: address.slice(address.lastIndexOf("@") + 1) };
}

export interface RawHeader {
  name: string;
  value: string;
}

// Keeps order and duplicates, which the parsed headers object loses and
// which deciding whom to trust depends on.
export function parseRawHeaders(raw: string): RawHeader[] {
  const block = raw.split(/\r?\n\r?\n/, 1)[0].replace(/\r?\n[ \t]+/g, " ");
  return block.split(/\r?\n/).flatMap((line) => {
    const colon = line.indexOf(":");
    return colon > 0 ? [{ name: line.slice(0, colon).trim().toLowerCase(), value: line.slice(colon + 1).trim() }] : [];
  });
}

// Only the block the receiving server (Amazon SES, behind Resend) put on
// top can be believed. Everything from the first X-SES-RECEIPT down came
// with the message and may have been written by the sender.
function trustedHeaders(headers: RawHeader[]): RawHeader[] {
  const end = headers.findIndex((h) => h.name === "x-ses-receipt");
  return end === -1 ? [] : headers.slice(0, end);
}

export function trustedHeader(headers: RawHeader[], name: string): string | null {
  return trustedHeaders(headers).find((h) => h.name === name)?.value ?? null;
}

export function parseAuthResults(headers: RawHeader[], fromDomain: string): AuthResults | null {
  const line = trustedHeaders(headers).find(
    (h) => h.name === "authentication-results" && /^amazonses\.com\s*;/i.test(h.value),
  )?.value;
  if (!line) return null;

  const spf = line.match(/\bspf=(\w+)/i)?.[1].toLowerCase() ?? null;
  const dmarc = line.match(/\bdmarc=(\w+)/i)?.[1].toLowerCase() ?? null;
  const dkimParts = line.split(";").filter((p) => /^\s*dkim=/i.test(p));
  const dkimPasses = dkimParts.filter((p) => /^\s*dkim=pass/i.test(p));
  const dkim = dkimPasses.length > 0 ? "pass" : (dkimParts[0]?.match(/dkim=(\w+)/i)?.[1].toLowerCase() ?? null);

  const dkimAligned = dkimPasses.some((p) => {
    const signer = p.match(/header\.[id]=@?([^\s;]+)/i)?.[1];
    return Boolean(signer) && sameOrg(signer!.slice(signer!.lastIndexOf("@") + 1), fromDomain);
  });
  const envelope = line.match(/\benvelope-from=<?([^\s;>]+)/i)?.[1] ?? "";
  const spfAligned = spf === "pass" && sameOrg(envelope.slice(envelope.lastIndexOf("@") + 1), fromDomain);
  return { spf, dkim, dmarc, aligned: dmarc === "pass" || dkimAligned || spfAligned };
}

// --- domain helpers --------------------------------------------------------

export function orgDomain(host: string): string {
  return getDomain(host, { allowPrivateDomains: false }) ?? host.toLowerCase();
}

function sameOrg(a: string, b: string): boolean {
  return Boolean(a) && Boolean(b) && orgDomain(a) === orgDomain(b);
}

function label(domain: string): string {
  return getDomainWithoutSuffix(domain) ?? domain;
}

// Folds characters that look alike, so "paypa1", "paypaI" and "paypal" match.
function skeleton(s: string): string {
  return s.toLowerCase().replace(/rn/g, "m").replace(/vv/g, "w").replace(/[1i|]/g, "l").replace(/0/g, "o").replace(/-/g, "");
}

function oneEditApart(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) {
    // One changed character, or two neighbours swapped.
    return a.slice(i + 1) === b.slice(i + 1) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

function looksLike(candidate: string, real: string): boolean {
  if (candidate === real) return false;
  return skeleton(candidate) === skeleton(real) || (real.length >= 6 && oneEditApart(candidate, real));
}

function lookalikeOf(domain: string, ownDomain: string): string | null {
  const org = orgDomain(domain);
  const own = orgDomain(ownDomain);
  if (org === own || FREEMAIL.has(org)) return null;
  const l = label(org);
  // The same name on another ending (cnbcode.co for cnbcode.com) counts for
  // the reader's own domain only; big brands really do own many endings.
  if (l === label(own) || looksLike(l, label(own))) return own;
  if (BRANDS.some((b) => b.labels.includes(l))) return null;
  for (const b of BRANDS) {
    const hit = b.labels.find((real) => looksLike(l, real));
    if (hit) return b.name;
  }
  return null;
}

// --- body helpers ----------------------------------------------------------

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/gi, " ").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'").replace(/&amp;/gi, "&");
}

// Cuts out <style> and <script> with their contents. A plain scan, because
// the obvious regex goes quadratic on many unclosed tags.
function dropBlocks(html: string): string {
  const lower = html.toLowerCase();
  let out = "";
  let pos = 0;
  for (const m of lower.matchAll(/<(style|script)\b/g)) {
    if (m.index < pos) continue;
    out += html.slice(pos, m.index) + " ";
    const close = lower.indexOf(`</${m[1]}`, m.index);
    if (close === -1) return out;
    pos = close;
  }
  return out + html.slice(pos);
}

function htmlToText(html: string): string {
  return decodeEntities(dropBlocks(html).replace(/<[^<>]*>/g, " "));
}

function collapse(text: string): string {
  return text.replace(/[^\S\n]+/g, " ").replace(/\n\s+/g, "\n");
}

// Drops quoted history, so replying to a scam (or forwarding one to a
// colleague who answers) doesn't flag the reply.
function withoutQuotes(text: string): string {
  const cut = text.search(/^\s*(?:on\b.{5,200}\bwrote:|-{2,}\s*original message\s*-{2,})/im);
  return (cut > 0 ? text.slice(0, cut) : text).split(/\r?\n/).filter((l) => !/^\s*>/.test(l)).join("\n");
}

function hostOf(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.hostname : null;
  } catch {
    return null;
  }
}

function linkReasons(html: string, text: string, senderVerified: boolean) {
  const found = new Map<string, { points: number; text: string }>();
  const hosts: string[] = [];

  for (const piece of html.split(/<a(?=\s)/i).slice(1)) {
    const tagEnd = piece.indexOf(">");
    if (tagEnd === -1) continue;
    const href = piece.slice(0, Math.min(tagEnd, 4000)).match(/\shref\s*=\s*["']?([^"'\s>]+)/i)?.[1];
    const host = href ? hostOf(decodeEntities(href)) : null;
    if (!host) continue;
    hosts.push(host);
    const shown = htmlToText(piece.slice(tagEnd + 1, tagEnd + 501).split(/<\/a/i)[0]).trim().match(/^(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?:[/?#:]\S*)?$/i)?.[1];
    // Newsletters wrap links in click trackers, so from a verified sender a
    // mismatch is normal.
    if (shown && getDomain(shown) && !sameOrg(shown, host) && !senderVerified) {
      found.set("link_mismatch", { points: 2, text: `A link shows ${shown} but really opens ${host}.` });
    }
  }
  for (const m of text.matchAll(/https?:\/\/[^\s<>"')\]]+/gi)) {
    const host = hostOf(m[0]);
    if (host) hosts.push(host);
  }
  for (const host of hosts) {
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.startsWith("[")) {
      found.set("link_ip", { points: 3, text: `A link goes to a bare IP address (${host}) instead of a website name.` });
    } else if (/(?:^|\.)xn--/.test(host)) {
      found.set("link_punycode", { points: 2, text: `A link uses special characters that can imitate another site (${host}).` });
    }
  }
  return found;
}

// --- history ---------------------------------------------------------------

export interface FlaggedMessage {
  thread_id: string;
  from_address: string;
  reply_to_addresses: string[] | null;
}

// Writing to someone normally makes them a known contact. Not when their
// mail was flagged: answering a scammer must not switch the warnings off,
// and their next email often comes from the other address they asked
// replies to go to.
export function judgeHistory(params: {
  address: string;
  flagged: FlaggedMessage[];
  // Threads of the stored messages this email's headers say it answers.
  answeredThreadIds: string[];
  wroteToThem: boolean;
}): { knownContact: boolean; linkedToFlagged: boolean } {
  const { address, flagged, answeredThreadIds, wroteToThem } = params;
  const isSender = (f: FlaggedMessage) => parseAddress(f.from_address).address === address;
  const linkedToFlagged = flagged.some((f) =>
    answeredThreadIds.includes(f.thread_id) ||
    (!isSender(f) && (f.reply_to_addresses ?? []).some((r) => parseAddress(r).address === address))
  );
  return { linkedToFlagged, knownContact: wroteToThem && !linkedToFlagged && !flagged.some(isSender) };
}

// --- the check -------------------------------------------------------------

export function analyzeEmail(input: SafetyInput): SafetyResult {
  const reasons: (Reason & { points: number })[] = [];
  const add = (code: string, points: number, text: string) => reasons.push({ code, points, text });

  const from = parseAddress(input.from);
  const fromOrg = orgDomain(from.domain);
  const ownOrg = orgDomain(input.ownDomain);
  const verified = input.auth?.aligned === true;
  const trustedContact = input.knownContact && verified;

  if (input.linkedToFlagged) {
    add("linked_to_flagged", 3, "Continues a conversation where an earlier email was flagged.");
  }

  // Who sent it
  if ((input.fromHeaderCount ?? 1) > 1) {
    add("multiple_from", 3, "Has more than one From address, a trick used to hide the real sender.");
  }
  if (input.auth?.dmarc === "fail") {
    if (fromOrg === ownOrg) {
      add("spoofed_own_domain", 6, `Claims to come from your own domain (${fromOrg}), but that could not be verified.`);
    } else {
      add("dmarc_fail", 3, `The sender address is probably faked: this did not pass ${fromOrg}'s checks.`);
    }
  } else if (input.auth && !verified) {
    add("unverified_sender", 1, `Nothing proves this really came from ${fromOrg}.`);
  }

  const fromLookalike = lookalikeOf(from.domain, input.ownDomain);
  if (fromLookalike) {
    add("lookalike_domain", 4, `The sender's domain (${fromOrg}) closely imitates ${fromLookalike}.`);
  }

  const nameEmail = from.name.match(/[^\s<>"'(]{1,64}@([a-z0-9.-]+\.[a-z]{2,})/i);
  if (nameEmail && !sameOrg(nameEmail[1], from.domain)) {
    add("name_shows_other_address", 3, `The sender's name shows ${nameEmail[0]}, but the real address is ${from.address}.`);
  }
  const brand = BRANDS.find((b) => b.pattern.test(from.name));
  if (brand && !fromLookalike && !brand.labels.includes(label(fromOrg)) && fromOrg !== ownOrg) {
    add("brand_mismatch", 3, `Uses the name ${brand.name}, but was sent from ${fromOrg}.`);
  }

  // Where a reply would go. Skipped for the reader's own domain, where
  // contact forms set Reply-To to the visitor's address on purpose.
  if (!(fromOrg === ownOrg && verified)) {
    for (const value of input.replyTo) {
      const reply = parseAddress(value);
      const replyOrg = orgDomain(reply.domain);
      if (!reply.domain || replyOrg === fromOrg) continue;
      const imitated = lookalikeOf(reply.domain, input.ownDomain);
      if (imitated) {
        add("reply_to_lookalike", 4, `Replies would go to ${reply.address}, which imitates ${imitated}.`);
      } else if (FREEMAIL.has(replyOrg) && !FREEMAIL.has(fromOrg)) {
        add("reply_to_freemail", verified ? 2 : 3, `Replies would go to a free email account (${reply.address}), not to ${fromOrg}.`);
      } else if (!verified || FREEMAIL.has(fromOrg)) {
        add("reply_to_mismatch", 1, `Replies would go to a different address (${reply.address}).`);
      }
      break;
    }
  }

  if (input.domainAgeDays !== null && input.domainAgeDays < 90) {
    const days = Math.max(0, Math.floor(input.domainAgeDays));
    add("new_domain", days < 30 ? 3 : 2, `The sender's domain (${fromOrg}) was registered only ${days} day${days === 1 ? "" : "s"} ago.`);
  }

  // What the receiving server's own filters said
  if (input.virusVerdict?.toUpperCase() === "FAIL") add("virus", 6, "The mail server's virus scan flagged this email.");
  if (input.spamVerdict?.toUpperCase() === "FAIL") add("spam_filter", 3, "The mail server's spam filter flagged this email.");

  // Attachments, by name only
  for (const fileName of input.attachmentNames) {
    const ext = fileName.trim().toLowerCase().split(".").pop() ?? "";
    if (DANGEROUS_EXT.has(ext)) {
      add("dangerous_attachment", 5, `The attachment "${fileName}" is a program that could harm your device.`);
    } else if (WEBPAGE_EXT.has(ext)) {
      add("webpage_attachment", 3, `The attachment "${fileName}" opens as a web page, often used for fake login screens.`);
    } else if (MACRO_EXT.has(ext)) {
      add("macro_attachment", 3, `The attachment "${fileName}" can run hidden code (macros).`);
    } else continue;
    break;
  }

  // What it says
  const html = collapse((input.html ?? "").slice(0, MAX_SCAN_CHARS));
  const plain = collapse((input.text?.trim() ? input.text : htmlToText(html)).slice(0, MAX_SCAN_CHARS));
  const wording = `${collapse((input.subject ?? "").slice(0, 1000))}\n${withoutQuotes(plain)}`;
  for (const rule of WORDING) {
    if (trustedContact && !rule.always) continue;
    if (rule.pattern.test(wording) && (rule.alsoNeeds?.test(wording) ?? true)) add(rule.code, rule.points, rule.text);
  }
  for (const [code, r] of linkReasons(html, plain, verified)) add(code, r.points, r.text);

  const score = reasons.reduce((sum, r) => sum + r.points, 0);
  reasons.sort((a, b) => b.points - a.points);
  return {
    verdict: score >= LIKELY_SCAM_AT ? "likely_scam" : score >= SUSPICIOUS_AT ? "suspicious" : "ok",
    score,
    reasons: reasons.map(({ code, text }) => ({ code, text })),
  };
}
