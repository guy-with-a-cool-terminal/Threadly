import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, MailOpen, Archive, ArchiveRestore, Ban, ShieldCheck, Star, Trash2, RotateCcw, ArrowLeft, Reply, Forward } from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import { deleteThreadForever } from "../lib/api";
import { MessageView } from "./MessageView";
import { Composer } from "./Composer";
import { ConfirmDialog } from "./ConfirmDialog";
import type { Message, Thread } from "../lib/types";
import "./conversation.css";

// Conversations up to this long open fully expanded; longer ones open with
// just the latest exchange, the rest one click away.
const EXPAND_ALL_UP_TO = 4;

// "Re: " once, the way every mail client prefixes a reply.
function replySubject(subject: string | null): string {
  const base = subject?.trim() ?? "";
  if (!base) return "Re:";
  return /^re:/i.test(base) ? base : `Re: ${base}`;
}

async function fetchThreadWithMessages(threadId: string): Promise<{ thread: Thread | null; messages: Message[] }> {
  const [{ data: threadRow, error: threadError }, { data: messageRows, error: messagesError }] = await Promise.all([
    supabase.from("threads").select("*").eq("id", threadId).maybeSingle(),
    supabase.from("messages").select("*").eq("thread_id", threadId).order("created_at", { ascending: true }),
  ]);
  if (threadError) throw threadError;
  if (messagesError) throw messagesError;
  return { thread: (threadRow as Thread) ?? null, messages: (messageRows as Message[]) ?? [] };
}

// The reading pane: shown alongside ThreadList rather than replacing it,
// so the list never disappears while you're reading a message (the
// biggest structural gap versus a real mailbox client). Also owns the
// per-thread action toolbar (archive/trash/spam/star/read state) - these
// are state toggles on the thread row itself, not folder-specific
// behaviors, so the same set of buttons works no matter which folder you
// opened the thread from.
export function ThreadDetail({
  mailboxId,
  mailboxAddress,
  threadId,
  focusMessageId,
  onClosed,
}: {
  mailboxId: string;
  mailboxAddress: string;
  threadId: string;
  // Opened from Sent: the specific message to expand and scroll to.
  focusMessageId?: string;
  onClosed?: () => void;
}) {
  const queryClient = useQueryClient();
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [composing, setComposing] = useState<"reply" | "forward" | null>(null);
  const itemRefs = useRef(new Map<string, HTMLDivElement>());
  const composerRef = useRef<HTMLDivElement>(null);
  const openedRef = useRef(false);
  // Set after sending, so the new message is scrolled to once it loads.
  const scrollToNewest = useRef(false);

  const { data, isLoading } = useQuery({
    queryKey: ["thread", threadId],
    queryFn: () => fetchThreadWithMessages(threadId),
  });
  const thread = data?.thread ?? null;
  const messages = data?.messages ?? [];
  const lastMessage = messages[messages.length - 1];

  useEffect(() => {
    if (!lastMessage) return;
    const firstOpen = !openedRef.current;
    openedRef.current = true;
    setExpandedIds((prev) => {
      const next = new Set(prev).add(lastMessage.id);
      if (firstOpen) {
        const initial = messages.length <= EXPAND_ALL_UP_TO ? messages : messages.slice(-2);
        initial.forEach((m) => next.add(m.id));
      }
      return next;
    });
    if (scrollToNewest.current && !firstOpen) {
      scrollToNewest.current = false;
      scrollToMessage(lastMessage.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastMessage?.id]);

  // Waits for the message to be loaded: just after sending, the cached
  // conversation may not include it yet.
  const focusLoaded = Boolean(focusMessageId) && messages.some((m) => m.id === focusMessageId);
  useEffect(() => {
    if (!focusMessageId || !focusLoaded) return;
    setExpandedIds((prev) => new Set(prev).add(focusMessageId));
    scrollToMessage(focusMessageId);
  }, [focusMessageId, focusLoaded]);

  useEffect(() => {
    if (composing) composerRef.current?.scrollIntoView({ block: "nearest" });
  }, [composing]);

  // Next frame, once the message has been laid out at its expanded height.
  function scrollToMessage(id: string) {
    requestAnimationFrame(() => itemRefs.current.get(id)?.scrollIntoView({ block: "start" }));
  }

  // Opening a thread marks it read - the same "you've seen this now"
  // convention every mailbox client uses.
  useEffect(() => {
    if (thread && !thread.is_read) {
      supabase
        .from("threads")
        .update({ is_read: true })
        .eq("id", threadId)
        .then(() => {
          queryClient.invalidateQueries({ queryKey: ["thread", threadId] });
          queryClient.invalidateQueries({ queryKey: ["threads", mailboxId] });
          queryClient.invalidateQueries({ queryKey: ["unread-count", mailboxId] });
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thread?.id, thread?.is_read]);

  useEffect(() => {
    const channel = supabase
      .channel(`thread-${threadId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `thread_id=eq.${threadId}` },
        () => queryClient.invalidateQueries({ queryKey: ["thread", threadId] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [threadId, queryClient]);

  function toggle(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function invalidateListsAndClose() {
    queryClient.invalidateQueries({ queryKey: ["threads", mailboxId] });
    queryClient.invalidateQueries({ queryKey: ["sent-messages", mailboxId] });
    queryClient.invalidateQueries({ queryKey: ["unread-count", mailboxId] });
    onClosed?.();
  }

  const patchThread = useMutation({
    mutationFn: async (patch: Partial<Pick<Thread, "is_read" | "archived_at" | "deleted_at" | "is_spam" | "starred">>) => {
      const { error } = await supabase.from("threads").update(patch).eq("id", threadId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["thread", threadId] });
      invalidateListsAndClose();
    },
  });

  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const deleteForever = useMutation({
    mutationFn: () => deleteThreadForever(threadId),
    onSuccess: () => {
      setConfirmingDelete(false);
      invalidateListsAndClose();
    },
  });

  if (isLoading) return <div className="centered">Loading…</div>;
  if (!thread) return <div className="centered">That thread doesn't exist, or you don't have access to it.</div>;

  const replyTo = lastMessage
    ? lastMessage.direction === "inbound"
      ? lastMessage.from_address
      : lastMessage.to_addresses[0]
    : "";

  // Reply defaults to everyone else who was on the original message (a
  // "reply all" by default, editable/removable in the Cc field) rather
  // than a separate Reply vs Reply-all flow.
  const selfAddress = mailboxAddress.toLowerCase();
  const replyAllCc = lastMessage
    ? Array.from(new Set([...(lastMessage.to_addresses ?? []), ...(lastMessage.cc_addresses ?? [])]))
        .filter((addr) => addr.toLowerCase() !== selfAddress && addr.toLowerCase() !== replyTo.toLowerCase())
    : [];

  const allExpanded = messages.every((m) => expandedIds.has(m.id));

  function handleDeleteForever() {
    deleteForever.reset();
    setConfirmingDelete(true);
  }

  return (
    <div className="thread-detail">
      <button type="button" className="mail-back-link" onClick={onClosed}>
        <ArrowLeft size={16} />
        Back
      </button>
      <div className="thread-toolbar">
        <button
          type="button"
          className="icon-button"
          title={thread.is_read ? "Mark unread" : "Mark read"}
          aria-label={thread.is_read ? "Mark unread" : "Mark read"}
          onClick={() => patchThread.mutate({ is_read: !thread.is_read })}
        >
          {thread.is_read ? <Mail size={18} /> : <MailOpen size={18} />}
        </button>
        <button
          type="button"
          className="icon-button"
          title={thread.archived_at ? "Move to inbox" : "Archive"}
          aria-label={thread.archived_at ? "Move to inbox" : "Archive"}
          onClick={() => patchThread.mutate({ archived_at: thread.archived_at ? null : new Date().toISOString() })}
        >
          {thread.archived_at ? <ArchiveRestore size={18} /> : <Archive size={18} />}
        </button>
        <button
          type="button"
          className="icon-button"
          title={thread.is_spam ? "Not spam" : "Mark as spam"}
          aria-label={thread.is_spam ? "Not spam" : "Mark as spam"}
          onClick={() => patchThread.mutate({ is_spam: !thread.is_spam })}
        >
          {thread.is_spam ? <ShieldCheck size={18} /> : <Ban size={18} />}
        </button>
        <button
          type="button"
          className={`icon-button ${thread.starred ? "icon-button-active" : ""}`}
          title={thread.starred ? "Unstar" : "Star"}
          aria-label={thread.starred ? "Unstar" : "Star"}
          onClick={() => patchThread.mutate({ starred: !thread.starred })}
        >
          <Star size={18} fill={thread.starred ? "currentColor" : "none"} />
        </button>
        {thread.deleted_at ? (
          <>
            <button
              type="button"
              className="icon-button"
              title="Restore"
              aria-label="Restore"
              onClick={() => patchThread.mutate({ deleted_at: null })}
            >
              <RotateCcw size={18} />
            </button>
            <button
              type="button"
              onClick={handleDeleteForever}
              disabled={deleteForever.isPending}
              style={{ background: "transparent", color: "var(--danger)", borderColor: "var(--danger-soft)" }}
            >
              <Trash2 size={15} style={{ marginRight: "0.4rem", verticalAlign: "-3px" }} />
              {deleteForever.isPending ? "Deleting…" : "Delete forever"}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="icon-button icon-button-danger"
            title="Move to trash"
            aria-label="Move to trash"
            onClick={() => patchThread.mutate({ deleted_at: new Date().toISOString() })}
          >
            <Trash2 size={18} />
          </button>
        )}
      </div>

      <div className="conversation-head">
        <h2>{thread.subject || "(no subject)"}</h2>
        {messages.length > 1 && (
          <div className="conversation-meta muted">
            <span>{messages.length} messages</span>
            <button
              type="button"
              className="conversation-toggle no-print"
              onClick={() =>
                setExpandedIds(new Set(allExpanded ? [lastMessage.id] : messages.map((m) => m.id)))
              }
            >
              {allExpanded ? "Collapse" : "Expand all"}
            </button>
          </div>
        )}
      </div>
      <div className="message-list">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`conversation-item conversation-item-${m.direction}`}
            ref={(el) => {
              if (el) itemRefs.current.set(m.id, el);
              else itemRefs.current.delete(m.id);
            }}
          >
            <MessageView message={m} expanded={expandedIds.has(m.id)} onToggle={() => toggle(m.id)} />
          </div>
        ))}
      </div>

      {lastMessage && !composing && (
        <div className="conversation-actions no-print">
          <button type="button" className="icon-label-button" onClick={() => setComposing("reply")}>
            <Reply size={16} />
            Reply
          </button>
          <button
            type="button"
            className="icon-label-button button-secondary"
            onClick={() => setComposing("forward")}
          >
            <Forward size={16} />
            Forward
          </button>
        </div>
      )}
      <div ref={composerRef}>
      {lastMessage && composing === "reply" && (
        <Composer
          mailboxId={mailboxId}
          defaultTo={replyTo}
          defaultCc={replyAllCc.join(", ")}
          defaultSubject={replySubject(thread.subject)}
          inReplyToMessageId={lastMessage.id}
          onForward={() => setComposing("forward")}
          onDiscard={() => setComposing(null)}
          onSent={() => {
            scrollToNewest.current = true;
            setComposing(null);
          }}
        />
      )}
      {lastMessage && composing === "forward" && (
        <Composer
          mailboxId={mailboxId}
          defaultSubject={thread.subject ? `Fwd: ${thread.subject}` : "Fwd:"}
          forwardBody={lastMessage.body_text ?? ""}
          onSent={() => setComposing(null)}
          onDiscard={() => setComposing(null)}
        />
      )}
      </div>
      <ConfirmDialog
        open={confirmingDelete}
        title="Delete forever?"
        tone="danger"
        confirmLabel="Delete forever"
        busyLabel="Deleting…"
        busy={deleteForever.isPending}
        error={deleteForever.error ? (deleteForever.error as Error).message : null}
        onConfirm={() => deleteForever.mutate()}
        onCancel={() => setConfirmingDelete(false)}
      >
        <p>This conversation and its attachments will be permanently deleted. This can't be undone.</p>
      </ConfirmDialog>
    </div>
  );
}
