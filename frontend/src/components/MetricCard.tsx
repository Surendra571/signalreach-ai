import { LucideIcon, TrendingUp } from "lucide-react";

interface MetricCardProps {
  label: string;
  value: string | number;
  icon: LucideIcon;
  accent?: "violet" | "blue" | "cyan" | "success" | "warning";
  trendLabel?: string;
}

const ACCENT_MAP = {
  violet: "bg-[#F0EEFF] text-[#6554E8]",
  blue: "bg-[#3C72E8]/10 text-[#3C72E8]",
  cyan: "bg-[#32C7D9]/15 text-[#198E9D]",
  success: "bg-[#20A779]/10 text-[#20A779]",
  warning: "bg-[#E9A23B]/15 text-[#B47417]",
};

export function MetricCard({
  label,
  value,
  icon: Icon,
  accent = "violet",
  trendLabel,
}: MetricCardProps) {
  return (
    <div className="rounded-2xl border border-[#E9EAF2] bg-white p-5 shadow-sm transition-colors hover:border-[#6554E8]/30">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-[#777B91]">{label}</div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-[#17172A]">{value}</div>
        </div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${ACCENT_MAP[accent]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      {trendLabel && (
        <div className="mt-3 flex items-center gap-1 text-xs text-[#777B91]">
          <TrendingUp className="h-3.5 w-3.5 text-[#20A779]" />
          <span>{trendLabel}</span>
        </div>
      )}
    </div>
  );
}
