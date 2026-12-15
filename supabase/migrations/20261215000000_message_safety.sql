-- Scam/phishing check result for each inbound message, written by the
-- inbound-email and check-message edge functions (service role). Null
-- verdict = never checked (outbound mail, mail stored before this existed,
-- or a check that failed - a failed check never blocks storing the email).
-- Advisory only: nothing is deleted or moved to spam based on this.
alter table public.messages
  add column safety_verdict text
    check (safety_verdict in ('ok', 'suspicious', 'likely_scam')),
  -- Array of { code, text } shown to the reader as the reasons.
  add column safety_reasons jsonb,
  -- { spf, dkim, dmarc, aligned } as reported by the receiving server.
  add column safety_auth jsonb,
  add column reply_to_addresses text[];
