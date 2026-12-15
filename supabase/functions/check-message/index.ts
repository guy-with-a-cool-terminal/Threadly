// Runs the scam check on one already-stored inbound message, for mail that
// arrived before the check existed or whose check failed. Re-fetches the
// original from Resend, because the raw headers are not stored here.
// Available to the mailbox's owner or an admin.

import { supabaseAdmin, supabaseAsCaller } from "../_shared/supabaseAdmin.ts";
import { corsHeaders, handleCorsPreflight, jsonResponse } from "../_shared/cors.ts";
import { resendClientFor } from "../_shared/resend.ts";
import { runSafetyCheck } from "../_shared/safetyCheck.ts";

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: corsHeaders });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return jsonResponse({ error: "Missing Authorization header" }, 401);
  const callerClient = supabaseAsCaller(authHeader);
  const { data: userResult, error: userError } = await callerClient.auth.getUser();
  if (userError || !userResult?.user) return jsonResponse({ error: "Not authenticated" }, 401);

  let body: { messageId?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }
  if (!body.messageId) return jsonResponse({ error: "messageId is required" }, 400);

  // Ownership check via RLS: runs as the caller, so it only finds messages
  // in their own mailbox (or any, for an admin).
  const { data: owned } = await callerClient.from("messages").select("id").eq("id", body.messageId).maybeSingle();
  if (!owned) return jsonResponse({ error: "Message not found or not yours" }, 404);

  const db = supabaseAdmin();
  const { data: message, error: messageError } = await db
    .from("messages")
    .select("id, mailbox_id, direction, resend_message_id, in_reply_to_header, references_header, mailboxes(domains(domain_name, resend_account_label))")
    .eq("id", owned.id)
    .single();
  if (messageError) return jsonResponse({ error: "Could not load the message" }, 500);
  if (message.direction !== "inbound" || !message.resend_message_id) {
    return jsonResponse({ error: "Only received emails can be checked" }, 400);
  }

  // deno-lint-ignore no-explicit-any
  const domain = (message.mailboxes as any)?.domains;
  if (!domain?.resend_account_label) return jsonResponse({ error: "Mailbox's domain is not configured" }, 500);

  try {
    const resend = await resendClientFor(domain.resend_account_label);
    const { data: email, error } = await resend.emails.receiving.get(message.resend_message_id);
    if (error || !email) {
      console.error("check-message: receiving.get failed", error);
      return jsonResponse({ error: "The original email is no longer available to check" }, 502);
    }
    const columns = await runSafetyCheck(db, {
      mailboxId: message.mailbox_id,
      messageId: message.id,
      ownDomain: domain.domain_name,
      email,
      inReplyToHeader: message.in_reply_to_header,
      referencesHeader: message.references_header,
    });
    if (!columns.safety_verdict) return jsonResponse({ error: "The check could not be completed" }, 500);

    const { error: updateError } = await db.from("messages").update(columns).eq("id", message.id);
    if (updateError) throw updateError;
    return jsonResponse({ ok: true, verdict: columns.safety_verdict });
  } catch (err) {
    console.error("check-message: failed", err);
    return jsonResponse({ error: "The check could not be completed" }, 500);
  }
});
