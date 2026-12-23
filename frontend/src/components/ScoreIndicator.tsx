interface ScoreIndicatorProps {
  score: number | null | undefined;
  showLabel?: boolean;
}

export function getSignalStrength(score: number): "Strong" | "Moderate" | "Weak" {
  if (score >= 70) return "Strong";
  if (score >= 45) return "Moderate";
  return "Weak";
}

export function ScoreIndicator({ score, showLabel = true }: ScoreIndicatorProps) {
  if (score === null || score === undefined) {
    return <span className="text-xs text-[#777B91]">—</span>;
  }

  const strength = getSignalStrength(score);
  const colorCls =
    strength === "Strong"
      ? "bg-[#20A779]/10 text-[#20A779] border-[#20A779]/25"
      : strength === "Moderate"
      ? "bg-[#E9A23B]/15 text-[#B47417] border-[#E9A23B]/30"
      : "bg-[#DF5B66]/10 text-[#DF5B66] border-[#DF5B66]/25";

  return (
    <div className="inline-flex items-center gap-2">
      <span
        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${colorCls}`}
      >
        {score}/100
      </span>
      {showLabel && <span className="text-xs text-[#777B91]">{strength}</span>}
    </div>
  );
}
