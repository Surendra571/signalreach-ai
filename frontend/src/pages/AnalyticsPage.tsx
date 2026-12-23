import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Users, CheckCircle2, XCircle, Sparkles, MailCheck } from "lucide-react";
import { analyticsService } from "../services/analyticsService";
import { PageHeader } from "../components/PageHeader";
import { MetricCard } from "../components/MetricCard";
import { ErrorState, LoadingState } from "../components/States";

export function AnalyticsPage() {
  const [days, setDays] = useState<7 | 30 | 90>(30);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["analytics", days],
    queryFn: () => analyticsService.getAnalytics(days),
  });

  if (isLoading) return <LoadingState message="Calculating research analytics..." />;
  if (error || !data) {
    return (
      <ErrorState
        message={`Failed to load analytics: ${(error as Error)?.message || "Unknown error"}`}
        onRetry={() => refetch()}
      />
    );
  }

  const completionRate =
    data.total_runs > 0 ? Math.round((data.completed_runs / data.total_runs) * 100) : 0;
  const maxActivity = Math.max(1, ...data.activity_over_time.map((d) => d.total));
  const maxCategory = Math.max(1, ...data.signal_categories.map((c) => c.count));

  const totalSignals =
    data.signal_distribution.strong +
    data.signal_distribution.moderate +
    data.signal_distribution.weak;
  const strongPct = totalSignals
    ? Math.round((data.signal_distribution.strong / totalSignals) * 100)
    : 0;
  const modPct = totalSignals
    ? Math.round((data.signal_distribution.moderate / totalSignals) * 100)
    : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        subtitle="Real-time research throughput, signal quality, and human review metrics."
        actions={
          <div className="inline-flex rounded-xl border border-[#E9EAF2] bg-white p-1 text-xs">
            {([7, 30, 90] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
                  days === d
                    ? "bg-[#F0EEFF] text-[#6554E8]"
                    : "text-[#777B91] hover:text-[#17172A]"
                }`}
              >
                Last {d} days
              </button>
            ))}
          </div>
        }
      />

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <MetricCard
          label="Prospects Researched"
          value={data.total_prospects_researched}
          icon={Users}
          accent="violet"
        />
        <MetricCard
          label="Completed Runs"
          value={data.completed_runs}
          icon={CheckCircle2}
          accent="success"
          trendLabel={`${completionRate}% completion rate`}
        />
        <MetricCard
          label="Failed Runs"
          value={data.failed_runs}
          icon={XCircle}
          accent="warning"
        />
        <MetricCard
          label="Avg Signal Score"
          value={data.average_signal_score}
          icon={Sparkles}
          accent="cyan"
          trendLabel={`${data.strong_signal_percentage}% strong signals`}
        />
        <MetricCard
          label="Drafts Approved"
          value={`${data.drafts_approved} / ${data.drafts_generated}`}
          icon={MailCheck}
          accent="blue"
          trendLabel={`${data.drafts_rejected} rejected`}
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Research activity over time */}
        <div className="rounded-2xl border border-[#E9EAF2] bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-[#17172A]">Research Activity Over Time</h2>
          <p className="text-xs text-[#777B91] mb-4">Daily run volume in the last {days} days</p>
          {data.activity_over_time.length === 0 ? (
            <div className="flex h-44 items-center justify-center rounded-xl bg-[#F7F8FC] text-xs text-[#777B91]">
              No research runs in the last {days} days.
            </div>
          ) : (
            <div className="flex items-end gap-2.5 h-44 pt-4">
              {data.activity_over_time.map((item) => {
                const h = Math.max(12, Math.round((item.total / maxActivity) * 100));
                return (
                  <div key={item.date} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                    <span className="text-[11px] font-semibold text-[#17172A]">{item.total}</span>
                    <div className="w-full max-w-[32px] h-28 bg-[#F7F8FC] rounded-t-lg flex items-end overflow-hidden">
                      <div className="w-full bg-[#6554E8] rounded-t-lg" style={{ height: `${h}%` }} />
                    </div>
                    <span className="text-[10px] text-[#777B91] truncate w-full text-center">
                      {item.date.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. Signal strength distribution */}
        <div className="rounded-2xl border border-[#E9EAF2] bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-[#17172A]">Signal Strength Distribution</h2>
          <p className="text-xs text-[#777B91] mb-4">Strong (70+), Moderate (45–69), Weak (&lt;45)</p>
          <div className="flex items-center gap-8 pt-2">
            <div
              className="relative h-32 w-32 shrink-0 rounded-full flex items-center justify-center"
              style={{
                background:
                  totalSignals === 0
                    ? "#F0EEFF"
                    : `conic-gradient(#20A779 0% ${strongPct}%, #E9A23B ${strongPct}% ${
                        strongPct + modPct
                      }%, #DF5B66 ${strongPct + modPct}% 100%)`,
              }}
            >
              <div className="flex h-22 w-22 flex-col items-center justify-center rounded-full bg-white px-5 py-4">
                <span className="text-xl font-bold text-[#17172A]">{totalSignals}</span>
                <span className="text-[10px] text-[#777B91]">Total</span>
              </div>
            </div>
            <div className="space-y-2.5 text-xs flex-1">
              <div className="flex justify-between">
                <span className="text-[#17172A] font-medium">Strong</span>
                <span className="font-semibold text-[#20A779]">{data.signal_distribution.strong}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#17172A] font-medium">Moderate</span>
                <span className="font-semibold text-[#E9A23B]">{data.signal_distribution.moderate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#17172A] font-medium">Weak</span>
                <span className="font-semibold text-[#DF5B66]">{data.signal_distribution.weak}</span>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Draft review status & completion */}
        <div className="rounded-2xl border border-[#E9EAF2] bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-base font-semibold text-[#17172A]">Draft Review Outcomes</h2>
          <div className="space-y-3 text-xs">
            {[
              { label: "Approved", value: data.drafts_approved, color: "bg-[#20A779]" },
              { label: "Pending Review", value: data.drafts_pending, color: "bg-[#E9A23B]" },
              { label: "Rejected", value: data.drafts_rejected, color: "bg-[#DF5B66]" },
            ].map((row) => {
              const w = data.drafts_generated
                ? Math.round((row.value / data.drafts_generated) * 100)
                : 0;
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="font-medium text-[#17172A]">{row.label}</span>
                    <span className="text-[#777B91]">{row.value}</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#F7F8FC] overflow-hidden">
                    <div className={`h-full rounded-full ${row.color}`} style={{ width: `${w}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 4. Most common signal categories */}
        <div className="rounded-2xl border border-[#E9EAF2] bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-base font-semibold text-[#17172A]">Top Buying Signal Categories</h2>
          {data.signal_categories.length === 0 ? (
            <div className="text-xs text-[#777B91]">No signals extracted in this period yet.</div>
          ) : (
            <div className="space-y-3 text-xs">
              {data.signal_categories.map((cat) => {
                const w = Math.round((cat.count / maxCategory) * 100);
                return (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex justify-between">
                      <span className="font-medium capitalize text-[#17172A]">
                        {cat.category.replace(/_/g, " ")}
                      </span>
                      <span className="text-[#777B91]">{cat.count}</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#F7F8FC] overflow-hidden">
                      <div className="h-full rounded-full bg-[#3C72E8]" style={{ width: `${w}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
