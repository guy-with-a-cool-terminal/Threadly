// Gathers what the rules in safety.ts need (raw headers, domain age, known
// contacts) and returns the columns to store on the message. Links and
// attachments are never opened. Every lookup has a short timeout and fails
// open, and the whole check returns {} if it breaks: storing the email
// always matters more than scoring it.

import type { SupabaseClient } from "npm:@supabase/supabase-js@2.116.0";
import {
  analyzeEmail,
  type AuthResults,
  judgeHistory,
  orgDomain,
  parseAddress,
  parseAuthResults,
  parseRawHeaders,
  type RawHeader,
  type Reason,
  trustedHeader,
  type Verdict,
} from "./safety.ts";

const MAX_HEADER_BYTES = 256 * 1024;

export interface SafetyColumns {
  safety_verdict?: Verdict;
  safety_reasons?: Reason[];
  safety_auth?: AuthResults | null;
  reply_to_addresses?: string[] | null;
}

// The parts of Resend's "retrieve received email" response used here.
export interface ReceivedEmail {
  from: string;
  subject: string | null;
  text: string | null;
  html: string | null;
  reply_to: string[] | null;
  attachments: { filename: string | null }[];
  raw?: { download_url: string } | null;
}

export async function runSafetyCheck(
  db: SupabaseClient,
  params: {
    mailboxId: string;
    // Set when checking a message that is already stored.
    messageId?: string;
    ownDomain: string;
    email: ReceivedEmail;
    inReplyToHeader: string | null;
    referencesHeader: string | null;
  },
): Promise<SafetyColumns> {
  const { mailboxId, messageId, ownDomain, email, inReplyToHeader, referencesHeader } = params;
  try {
    const headers = await fetchRawHeaders(email.raw?.download_url);
    const fromHeaders = headers.filter((h) => h.name === "from");
    const from = fromHeaders[0]?.value ?? email.from;
    const sender = parseAddress(from);

    const [history, domainAgeDays] = await Promise.all([
      loadHistory(db, {
        mailboxId,
        messageId,
        address: sender.address,
        answeredIds: `${inReplyToHeader ?? ""} ${referencesHeader ?? ""}`.trim().split(/\s+/),
      }),
      fetchDomainAgeDays(sender.domain),
    ]);

    // Resend's SDK type (6.28.0) doesn't list `authentication` yet, though
    // the API returns it. Only its DMARC result is tied to the From domain.
    const summary = (email as { authentication?: { spf?: string; dkim?: string; dmarc?: string } | null }).authentication;
    const auth: AuthResults | null = parseAuthResults(headers, sender.domain) ??
      (summary
        ? {
          spf: summary.spf?.toLowerCase() ?? null,
          dkim: summary.dkim?.toLowerCase() ?? null,
          dmarc: summary.dmarc?.toLowerCase() ?? null,
          aligned: summary.dmarc?.toLowerCase() === "pass",
        }
        : null);

    const replyTo = email.reply_to ?? [];
    const result = analyzeEmail({
      from,
      fromHeaderCount: fromHeaders.length || 1,
      replyTo,
      subject: email.subject,
      text: email.text,
      html: email.html,
      attachmentNames: email.attachments.map((a) => a.filename ?? ""),
      ownDomain,
      auth,
      spamVerdict: trustedHeader(headers, "x-ses-spam-verdict"),
      virusVerdict: trustedHeader(headers, "x-ses-virus-verdict"),
      ...history,
      domainAgeDays,
    });

    return {
      safety_verdict: result.verdict,
      safety_reasons: result.reasons,
      safety_auth: auth,
      reply_to_addresses: replyTo.length > 0 ? replyTo : null,
    };
  } catch (err) {
    console.error("safety check failed, storing without a verdict", err);
    return {};
  }
}

// Reads only as far as the end of the headers, not the whole message.
async function fetchRawHeaders(url: string | undefined): Promise<RawHeader[]> {
  if (!url) return [];
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok || !res.body) {
      await res.body?.cancel();
      return [];
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let text = "";
    while (text.length < MAX_HEADER_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
      if (/\r?\n\r?\n/.test(text)) break;
    }
    await reader.cancel();
    return parseRawHeaders(text);
  } catch (err) {
    console.error("safety check: raw headers unavailable", err);
    return [];
  }
}

async function loadHistory(
  db: SupabaseClient,
  params: { mailboxId: string; messageId?: string; address: string; answeredIds: string[] },
): Promise<{ knownContact: boolean; linkedToFlagged: boolean }> {
  const { mailboxId, messageId, address, answeredIds } = params;
  // Strict shapes: these values come from the sender and go into filters.
  const ids = answeredIds.filter((id) => /^<[^\s<>"(),\\]+>$/.test(id)).slice(0, 50);
  const addressOk = /^[a-z0-9._%+-]+@[a-z0-9.-]+$/.test(address);

  const [flagged, answered, written] = await Promise.all([
    db.from("messages").select("id, thread_id, from_address, reply_to_addresses")
      .eq("mailbox_id", mailboxId).eq("direction", "inbound").in("safety_verdict", ["suspicious", "likely_scam"])
      .order("created_at", { ascending: false }).limit(500),
    ids.length
      ? db.from("messages").select("thread_id, direction, status").eq("mailbox_id", mailboxId).in("message_id_header", ids)
      : { data: [], error: null },
    addressOk
      ? db.from("messages").select("id").eq("mailbox_id", mailboxId).eq("direction", "outbound").eq("status", "sent")
        .contains("to_addresses", [address]).limit(1)
      : { data: [], error: null },
  ]);
  // Without the flagged list there is no telling who should be trusted.
  if (flagged.error) return { knownContact: false, linkedToFlagged: false };

  return judgeHistory({
    address,
    flagged: (flagged.data ?? []).filter((f) => f.id !== messageId),
    answeredThreadIds: (answered.data ?? []).map((m) => m.thread_id as string),
    wroteToThem: Boolean(written.data?.length) ||
      (answered.data ?? []).some((m) => m.direction === "outbound" && m.status === "sent"),
  });
}

// Registration date from the public RDAP registry. Sends the sender's
// domain name only. Some endings (.ke among them) may have no answer, which
// simply means no signal.
async function fetchDomainAgeDays(domain: string): Promise<number | null> {
  const org = orgDomain(domain);
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(org)) return null;
  try {
    const res = await fetch(`https://rdap.org/domain/${org}`, {
      headers: { Accept: "application/rdap+json" },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      await res.body?.cancel();
      return null;
    }
    const body = await res.json() as { events?: { eventAction?: string; eventDate?: string }[] };
    const registered = Date.parse(body.events?.find((e) => e.eventAction === "registration")?.eventDate ?? "");
    return Number.isNaN(registered) ? null : (Date.now() - registered) / 86_400_000;
  } catch {
    return null;
  }
}
