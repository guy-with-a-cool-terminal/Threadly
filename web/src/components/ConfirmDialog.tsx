import { useEffect, useId, useRef, type ReactNode } from "react";

type Props = {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  busyLabel?: string;
  tone?: "primary" | "danger";
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
};

// Styled replacement for window.confirm. Built on the native <dialog> so
// focus trapping, Esc to close and the backdrop come from the browser.
// Stays open while the action runs so failures show here instead of
// vanishing; the caller closes it on success.
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  busyLabel,
  tone = "primary",
  busy = false,
  error,
  onConfirm,
  onCancel,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // Destructive actions start on Cancel so a stray Enter is harmless.
      (tone === "danger" ? cancelRef : confirmRef).current?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open, tone]);

  return (
    <dialog
      ref={ref}
      className="confirm-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        // Esc: keep the browser from closing it on its own, so React state
        // stays the source of truth.
        e.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={(e) => {
        // A click on the <dialog> itself (not its contents) is the backdrop.
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div className="confirm-dialog-body">
        <h2 id={titleId}>{title}</h2>
        {children && <div className="confirm-dialog-message">{children}</div>}
        {error && <div className="error">{error}</div>}
        <div className="confirm-dialog-actions">
          <button ref={cancelRef} type="button" className="button-secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button
            ref={confirmRef}
            type="button"
            className={tone === "danger" ? "button-danger" : undefined}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? busyLabel ?? `${confirmLabel}…` : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
