import { useEffect, useState } from "react";
import { X } from "lucide-react";

interface ConfirmationModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  confirmVariant?: "primary" | "danger" | "success";
  requireReason?: boolean;
  reasonLabel?: string;
  isLoading?: boolean;
  onCancel: () => void;
  onConfirm: (reason?: string) => void;
}

export function ConfirmationModal({
  open,
  title,
  description,
  confirmLabel,
  confirmVariant = "primary",
  requireReason = false,
  reasonLabel = "Reason",
  isLoading = false,
  onCancel,
  onConfirm,
}: ConfirmationModalProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setReason("");
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && open) onCancel();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  const btnCls =
    confirmVariant === "danger"
      ? "bg-[#DF5B66] hover:bg-[#c94a55] text-white"
      : confirmVariant === "success"
      ? "bg-[#20A779] hover:bg-[#198f66] text-white"
      : "bg-[#6554E8] hover:bg-[#5342d6] text-white";

  function handleConfirm() {
    if (requireReason && !reason.trim()) {
      setError(`Please provide a ${reasonLabel.toLowerCase()}.`);
      return;
    }
    onConfirm(reason.trim() || undefined);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#17172A]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E9EAF2] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <h3 id="modal-title" className="text-base font-semibold text-[#17172A]">
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-[#777B91] hover:bg-[#F7F8FC]"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-sm text-[#777B91]">{description}</p>

        {requireReason && (
          <div className="mt-4">
            <label className="block text-xs font-medium text-[#17172A] mb-1">
              {reasonLabel} *
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError(null);
              }}
              placeholder="Enter reason..."
              className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2 text-sm text-[#17172A] focus:border-[#6554E8] focus:outline-none"
            />
            {error && <p className="mt-1 text-xs text-[#DF5B66]">{error}</p>}
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-[#E9EAF2] bg-white px-4 py-2 text-xs font-medium text-[#17172A] hover:bg-[#F7F8FC]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isLoading}
            className={`rounded-xl px-4 py-2 text-xs font-medium disabled:opacity-50 ${btnCls}`}
          >
            {isLoading ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
