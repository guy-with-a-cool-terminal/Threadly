import { useId, useRef, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Send, Reply, Forward, Save, Trash2, Paperclip, X, PenLine } from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import { sendEmail, fileToBase64 } from "../lib/api";
import { formatBytes } from "../lib/format";
import type { Draft } from "../lib/types";

function splitAddresses(value: string): string[] {
  return value.split(",").map((s) => s.trim()).filter(Boolean);
}

// Drafts only apply to a non-reply compose (fresh message or a forward) -
// replying within a thread keeps working exactly as before, send-only.
// Resuming a draft reply would need the thread's current last message to
// reply against, which the Drafts list (on InboxPage, outside any thread
// context) doesn't have.
export function Composer({
  mailboxId,
  defaultTo,
  defaultCc,
  defaultSubject,
  inReplyToMessageId,
  forwardBody,
  draft,
  signature,
  onSent,
  onSaved,
  onDiscard,
  onForward,
}: {
  mailboxId: string;
  defaultTo?: string;
  defaultCc?: string;
  defaultSubject?: string;
  inReplyToMessageId?: string;
  forwardBody?: string;
  draft?: Draft;
  signature?: string | null;
  onSent?: () => void;
  onSaved?: () => void;
  onDiscard?: () => void;
  onForward?: () => void;
}) {
  const isReply = Boolean(inReplyToMessageId);
  const isForward = forwardBody !== undefined;
  const queryClient = useQueryClient();
  const [draftId, setDraftId] = useState<string | undefined>(draft?.id);
  const [to, setTo] = useState(draft ? draft.to_addresses.join(", ") : defaultTo ?? "");
  const [cc, setCc] = useState(draft?.cc_addresses?.join(", ") ?? defaultCc ?? "");
  const [bcc, setBcc] = useState(draft?.bcc_addresses?.join(", ") ?? "");
  const [showCc, setShowCc] = useState(Boolean(defaultCc || draft?.cc_addresses?.length));
  const [showBcc, setShowBcc] = useState(Boolean(draft?.bcc_addresses?.length));
  const [subject, setSubject] = useState(draft?.subject ?? defaultSubject ?? "");
  // A brand new send (not a reply, not a forward, not a resumed draft that
  // already has body content) gets the mailbox's signature prefilled below
  // the cursor's starting point, plain-text-client style ("-- " delimiter
  // line). A resumed draft keeps exactly what was saved, and a reply/
  // forward never gets one auto-appended - see Composer's usage sites.
  const [body, setBody] = useState(() => {
    if (draft?.body_text) return draft.body_text;
    if (isForward) return `\n\n---------- Forwarded message ----------\n${forwardBody}`;
    if (!isReply && signature) return `\n\n-- \n${signature}`;
    return "";
  });
  const [files, setFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ids = useId();
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const invalidateDrafts = () => queryClient.invalidateQueries({ queryKey: ["drafts", mailboxId] });

  const send = useMutation({
    mutationFn: async () => {
      const attachments = await Promise.all(
        files.map(async (f) => ({
          fileName: f.name,
          contentType: f.type || undefined,
          contentBase64: await fileToBase64(f),
        })),
      );
      await sendEmail({
        mailboxId,
        to: splitAddresses(to),
        cc: splitAddresses(cc),
        bcc: splitAddresses(bcc),
        subject,
        text: body,
        inReplyToMessageId,
        attachments: attachments.length ? attachments : undefined,
      });
      if (draftId) {
        await supabase.from("drafts").delete().eq("id", draftId);
      }
    },
    onSuccess: () => {
      setBody("");
      setFiles([]);
      if (!isReply) {
        setTo("");
        setCc("");
        setBcc("");
        setSubject("");
      }
      setDraftId(undefined);
      invalidateDrafts();
      queryClient.invalidateQueries({ queryKey: ["threads", mailboxId] });
      queryClient.invalidateQueries({ queryKey: ["sent-messages", mailboxId] });
      // Without this the open conversation kept showing its cached copy,
      // with the reply you just sent missing.
      queryClient.invalidateQueries({ queryKey: ["thread"] });
      onSent?.();
    },
    onError: () => {
      // A failed send is recorded in the conversation too, marked "failed".
      queryClient.invalidateQueries({ queryKey: ["sent-messages", mailboxId] });
      queryClient.invalidateQueries({ queryKey: ["thread"] });
    },
  });

  const saveDraft = useMutation({
    mutationFn: async () => {
      const payload = {
        mailbox_id: mailboxId,
        to_addresses: splitAddresses(to),
        cc_addresses: splitAddresses(cc),
        bcc_addresses: splitAddresses(bcc),
        subject: subject || null,
        body_text: body || null,
        updated_at: new Date().toISOString(),
      };
      if (draftId) {
        const { error } = await supabase.from("drafts").update(payload).eq("id", draftId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("drafts").insert(payload).select("id").single();
        if (error) throw error;
        setDraftId(data.id as string);
      }
    },
    onSuccess: () => {
      setSavedAt(new Date().toLocaleTimeString());
      invalidateDrafts();
      onSaved?.();
    },
  });

  const discard = useMutation({
    mutationFn: async () => {
      if (draftId) {
        await supabase.from("drafts").delete().eq("id", draftId);
      }
    },
    onSuccess: () => {
      invalidateDrafts();
      onDiscard?.();
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    send.mutate();
  }

  const error = send.error ?? saveDraft.error ?? discard.error;
  const canSaveOrDiscard = !isReply;
  const title = isReply ? "Reply" : isForward ? "Forward" : draft ? "Draft" : "New message";
  const TitleIcon = isReply ? Reply : isForward ? Forward : PenLine;

  function addFiles(list: FileList | null) {
    if (!list?.length) return;
    const picked = Array.from(list);
    setFiles((prev) => [...prev, ...picked]);
    // Clear the input so picking the same file again still fires onChange.
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function removeFile(index: number) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }

  return (
    <form className="composer" onSubmit={handleSubmit}>
      <div className="composer-title">
        <TitleIcon size={15} />
        {title}
      </div>

      <div className="composer-fields">
        <div className="composer-row">
          <label htmlFor={`${ids}-to`}>To</label>
          <input
            id={`${ids}-to`}
            type="text"
            inputMode="email"
            autoComplete="off"
            placeholder="Recipients, separated by commas"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            required
          />
          {(!showCc || !showBcc) && (
            <div className="composer-row-toggles">
              {!showCc && (
                <button type="button" className="composer-link" onClick={() => setShowCc(true)}>
                  Cc
                </button>
              )}
              {!showBcc && (
                <button type="button" className="composer-link" onClick={() => setShowBcc(true)}>
                  Bcc
                </button>
              )}
            </div>
          )}
        </div>
        {showCc && (
          <div className="composer-row">
            <label htmlFor={`${ids}-cc`}>Cc</label>
            <input
              id={`${ids}-cc`}
              type="text"
              inputMode="email"
              autoComplete="off"
              placeholder="Copy others, separated by commas"
              value={cc}
              onChange={(e) => setCc(e.target.value)}
            />
          </div>
        )}
        {showBcc && (
          <div className="composer-row">
            <label htmlFor={`${ids}-bcc`}>Bcc</label>
            <input
              id={`${ids}-bcc`}
              type="text"
              inputMode="email"
              autoComplete="off"
              placeholder="Hidden from other recipients"
              value={bcc}
              onChange={(e) => setBcc(e.target.value)}
            />
          </div>
        )}
        <div className="composer-row">
          <label htmlFor={`${ids}-subject`}>Subject</label>
          <input
            id={`${ids}-subject`}
            placeholder="What is this about?"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            required
          />
        </div>
      </div>

      <textarea
        className="composer-body"
        aria-label="Message"
        placeholder={isReply ? "Write your reply…" : "Write your message…"}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={8}
        required
      />

      {files.length > 0 && (
        <ul className="composer-files" aria-label="Attachments">
          {files.map((f, i) => (
            <li key={`${f.name}-${f.size}-${i}`} className="composer-file">
              <Paperclip size={13} />
              <span className="composer-file-name">{f.name}</span>
              <span className="muted">{formatBytes(f.size)}</span>
              <button
                type="button"
                className="composer-file-remove"
                aria-label={`Remove ${f.name}`}
                title="Remove"
                onClick={() => removeFile(i)}
              >
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && <p className="error">{error instanceof Error ? error.message : String(error)}</p>}

      <div className="composer-actions">
        <button type="submit" disabled={send.isPending} className="icon-label-button">
          {isReply ? <Reply size={16} /> : isForward ? <Forward size={16} /> : <Send size={16} />}
          {send.isPending ? "Sending…" : isReply ? "Reply" : isForward ? "Forward" : "Send"}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          hidden
          onChange={(e) => addFiles(e.target.files)}
        />
        <button
          type="button"
          className="icon-button"
          title="Attach files"
          aria-label="Attach files"
          onClick={() => fileInputRef.current?.click()}
        >
          <Paperclip size={18} />
        </button>
        {isReply && onForward && (
          <button
            type="button"
            className="icon-button"
            title="Forward"
            aria-label="Forward"
            onClick={onForward}
          >
            <Forward size={18} />
          </button>
        )}
        {isReply && onDiscard && (
          <div className="composer-actions-end">
            <button
              type="button"
              onClick={onDiscard}
              disabled={send.isPending}
              className="icon-button icon-button-danger"
              title="Discard reply"
              aria-label="Discard reply"
            >
              <Trash2 size={18} />
            </button>
          </div>
        )}
        {canSaveOrDiscard && (
          <div className="composer-actions-end">
            {savedAt && <span className="muted">Saved {savedAt}</span>}
            <button
              type="button"
              onClick={() => saveDraft.mutate()}
              disabled={saveDraft.isPending}
              className="icon-label-button button-secondary"
            >
              <Save size={15} />
              {saveDraft.isPending ? "Saving…" : "Save draft"}
            </button>
            <button
              type="button"
              onClick={() => discard.mutate()}
              disabled={discard.isPending}
              className="icon-button icon-button-danger"
              title="Discard"
              aria-label="Discard"
            >
              <Trash2 size={18} />
            </button>
          </div>
        )}
      </div>
    </form>
  );
}
