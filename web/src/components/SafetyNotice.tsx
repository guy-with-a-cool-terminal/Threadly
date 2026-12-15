import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { checkMessage } from "../lib/api";
import type { Message, SafetyVerdict } from "../lib/types";
import "./safety.css";

// Small label for list rows. Nothing is shown for "ok": a green tick beside
// every ordinary email would promise more than an automatic check can.
export function SafetyBadge({ verdict }: { verdict: SafetyVerdict | null | undefined }) {
  if (verdict === "likely_scam") return <span className="badge safety-badge-scam">Likely scam</span>;
  if (verdict === "suspicious") return <span className="badge safety-badge-suspicious">Suspicious</span>;
  return null;
}

// Shown above the body of a received message, with the reasons spelled out
// so the reader can judge for themselves.
export function SafetyNotice({ message }: { message: Message }) {
  const queryClient = useQueryClient();
  const check = useMutation({
    mutationFn: () => checkMessage(message.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["thread", message.thread_id] });
      queryClient.invalidateQueries({ queryKey: ["threads", message.mailbox_id] });
    },
  });

  if (message.direction !== "inbound") return null;

  const verdict = message.safety_verdict;
  const reasons = message.safety_reasons ?? [];

  if (!verdict) {
    return (
      <div className="safety-line muted no-print">
        <ShieldQuestion size={15} />
        <span>{check.error ? (check.error as Error).message : "This email hasn't been checked for scams."}</span>
        <button type="button" className="safety-check-button" disabled={check.isPending} onClick={() => check.mutate()}>
          {check.isPending ? "Checking…" : "Check now"}
        </button>
      </div>
    );
  }

  if (verdict === "ok") {
    return (
      <div className="safety-line muted no-print">
        <ShieldCheck size={15} />
        <span>
          No warning signs found.{" "}
          {message.safety_auth?.aligned ? "Sender address verified." : "Sender address could not be verified."}
        </span>
      </div>
    );
  }

  const scam = verdict === "likely_scam";
  return (
    <div className={`safety-notice ${scam ? "safety-notice-scam" : "safety-notice-suspicious"}`} role="note">
      <ShieldAlert size={20} />
      <div>
        <strong>{scam ? "This looks like a scam" : "Be careful with this email"}</strong>
        <ul>
          {reasons.map((r) => (
            <li key={r.code}>{r.text}</li>
          ))}
        </ul>
        <p>
          {scam
            ? "Don't reply, pay, open links or share any details. This is an automatic check and can be wrong."
            : "Check with the sender another way before you pay, sign in or share details. This is an automatic check and can be wrong."}
        </p>
      </div>
    </div>
  );
}
