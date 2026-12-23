import { AlertCircle, Inbox, Loader2, RefreshCw } from "lucide-react";

export function LoadingState({ message = "Loading..." }: { message?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-[#E9EAF2] bg-white p-10 text-sm text-[#777B91]">
      <Loader2 className="h-4 w-4 animate-spin text-[#6554E8]" />
      <span>{message}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E9EAF2] bg-white p-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F0EEFF] text-[#6554E8]">
        <Inbox className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-[#17172A]">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-[#777B91]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#DF5B66]/30 bg-[#DF5B66]/5 p-4 text-sm text-[#DF5B66]">
      <div className="flex items-center gap-2.5">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DF5B66]/30 bg-white px-3 py-1.5 text-xs font-medium text-[#DF5B66] hover:bg-[#DF5B66]/10"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}
