import type { ReactNode } from "react";
import { humanize, statusColor } from "../../utils/format";

/* ── Loading ───────────────────────────────────────────────────── */

export function LoadingSpinner({ message = "Loading…" }: { message?: string }) {
  return <div className="loading-spinner">{message}</div>;
}

/* ── Error ──────────────────────────────────────────────────────── */

export function ErrorAlert({ message }: { message: string }) {
  return <div className="error-alert">{message}</div>;
}

/* ── Status badge ──────────────────────────────────────────────── */

export function StatusBadge({ status }: { status: string }) {
  const color = statusColor(status);
  return (
    <span
      className="badge"
      style={{
        color,
        background: `color-mix(in srgb, ${color} 14%, transparent)`,
      }}
    >
      {humanize(status)}
    </span>
  );
}

/* ── Modal ──────────────────────────────────────────────────────── */

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  actions?: ReactNode;
  maxWidth?: number;
}

export function Modal({ title, onClose, children, actions, maxWidth }: ModalProps) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        style={maxWidth ? { maxWidth } : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 className="modal-title">{title}</h2>
          <button className="btn-icon" onClick={onClose}>
            ✕
          </button>
        </div>
        {children}
        {actions && <div className="modal-actions">{actions}</div>}
      </div>
    </div>
  );
}

/* ── Confirm dialog ────────────────────────────────────────────── */

interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel = "Delete",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      title={title}
      onClose={onCancel}
      actions={
        <>
          <button className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn btn-danger" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
        {message}
      </p>
    </Modal>
  );
}
