interface StatusBadgeProps {
  status: string;
}

const STYLES: Record<string, string> = {
  completed: "bg-[#20A779]/10 text-[#20A779] border-[#20A779]/25",
  approved: "bg-[#20A779]/10 text-[#20A779] border-[#20A779]/25",
  verified: "bg-[#20A779]/10 text-[#20A779] border-[#20A779]/25",
  running: "bg-[#3C72E8]/10 text-[#3C72E8] border-[#3C72E8]/25",
  in_progress: "bg-[#3C72E8]/10 text-[#3C72E8] border-[#3C72E8]/25",
  pending: "bg-[#F0EEFF] text-[#6554E8] border-[#6554E8]/20",
  generated: "bg-[#3C72E8]/10 text-[#3C72E8] border-[#3C72E8]/25",
  needs_review: "bg-[#E9A23B]/15 text-[#B47417] border-[#E9A23B]/30",
  flagged: "bg-[#E9A23B]/15 text-[#B47417] border-[#E9A23B]/30",
  conflicting_evidence: "bg-[#E9A23B]/15 text-[#B47417] border-[#E9A23B]/30",
  insufficient_evidence: "bg-[#E9A23B]/15 text-[#B47417] border-[#E9A23B]/30",
  warning: "bg-[#E9A23B]/15 text-[#B47417] border-[#E9A23B]/30",
  failed: "bg-[#DF5B66]/10 text-[#DF5B66] border-[#DF5B66]/25",
  rejected: "bg-[#DF5B66]/10 text-[#DF5B66] border-[#DF5B66]/25",
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const normalized = (status || "pending").toLowerCase();
  const cls = STYLES[normalized] || "bg-[#F7F8FC] text-[#777B91] border-[#E9EAF2]";
  const label = normalized.replace(/_/g, " ");

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize whitespace-nowrap ${cls}`}
    >
      {label}
    </span>
  );
}
