import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import {
  Users,
  Activity,
  Sparkles,
  MailCheck,
  Plus,
  ArrowRight,
  Bell,
  Zap,
  UserPlus,
  FileCheck2,
} from "lucide-react";
import { analyticsService } from "../services/analyticsService";
import { PageHeader } from "../components/PageHeader";
import { MetricCard } from "../components/MetricCard";
import { StatusBadge } from "../components/StatusBadge";
import { ScoreIndicator } from "../components/ScoreIndicator";
import { Avatar } from "../components/Avatar";
import { EmptyState, ErrorState, LoadingState } from "../components/States";

export function OverviewPage() {
  const navigate = useNavigate();
  const [timeframe, setTimeframe] = useState<"daily" | "weekly" | "monthly">("daily");

  const daysMap = { daily: 7, weekly: 30, monthly: 90 };

  const {
    data: stats,
    isLoading: statsLoading,
    error: statsError,
    refetch: refetchStats,
  } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: analyticsService.getDashboardStats,
    refetchInterval: 15000,
  });

  const { data: analytics } = useQuery({
    queryKey: ["analytics", daysMap[timeframe]],
    queryFn: () => analyticsService.getAnalytics(daysMap[timeframe]),
    refetchInterval: 30000,
  });

  if (statsLoading) {
    return <LoadingState message="Loading SignalReach AI overview..." />;
  }

  if (statsError || !stats) {
    return (
      <ErrorState
        message={`Failed to load dashboard metrics: ${(statsError as Error)?.message || "Unknown error"}`}
        onRetry={() => refetchStats()}
      />
    );
  }

  const dist = analytics?.signal_distribution || { strong: 0, moderate: 0, weak: 0 };
  const totalSignals = dist.strong + dist.moderate + dist.weak;
  const strongPct = totalSignals ? Math.round((dist.strong / totalSignals) * 100) : 0;
  const modPct = totalSignals ? Math.round((dist.moderate / totalSignals) * 100) : 0;
  const weakPct = totalSignals ? Math.max(0, 100 - strongPct - modPct) : 0;

  const activitySeries = analytics?.activity_over_time || [];
  const maxBar = Math.max(1, ...activitySeries.map((d) => d.total));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        subtitle="Track your prospect research and personalised outreach activity."
        actions={
          <Link
            to="/research/new"
            className="inline-flex items-center gap-2 rounded-xl bg-[#6554E8] px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#5342d6]"
          >
            <Plus className="h-4 w-4" />
            Start Research
          </Link>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Total Prospects"
          value={stats.total_prospects}
          icon={Users}
          accent="violet"
          trendLabel="Active CRM & demo prospects"
        />
        <MetricCard
          label="Research Runs"
          value={stats.total_runs}
          icon={Activity}
          accent="blue"
          trendLabel={`${stats.completed_runs} completed runs`}
        />
        <MetricCard
          label="Qualified Signals"
          value={stats.qualified_signals}
          icon={Sparkles}
          accent="cyan"
          trendLabel="Signals scoring 60+ / 100"
        />
        <MetricCard
          label="Drafts Awaiting Review"
          value={stats.pending_reviews}
          icon={MailCheck}
          accent="warning"
          trendLabel={`${stats.approved_drafts} human-approved`}
        />
      </div>

      {/* Main Analytics + Right Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left 2 columns: Charts & Recent Activity */}
        <div className="xl:col-span-2 space-y-6">
          {/* Research Activity Chart */}
          <div className="rounded-2xl border border-[#E9EAF2] bg-white p-5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="text-base font-semibold text-[#17172A]">Research Activity</h2>
                <p className="text-xs text-[#777B91]">
                  Research runs executed over the last {daysMap[timeframe]} days
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-[#E9EAF2] bg-[#F7F8FC] p-1 text-xs">
                {(["daily", "weekly", "monthly"] as const).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setTimeframe(tf)}
                    className={`rounded-lg px-3 py-1 font-medium capitalize transition-colors ${
                      timeframe === tf
                        ? "bg-white text-[#6554E8] shadow-sm"
                        : "text-[#777B91] hover:text-[#17172A]"
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>

            {activitySeries.length === 0 ? (
              <div className="flex h-44 items-center justify-center rounded-xl bg-[#F7F8FC] text-xs text-[#777B91]">
                No research runs recorded in this period yet. Start a research run to see live activity.
              </div>
            ) : (
              <div className="flex items-end gap-3 h-44 pt-4 px-2">
                {activitySeries.map((day) => {
                  const pct = Math.max(12, Math.round((day.total / maxBar) * 100));
                  return (
                    <div key={day.date} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                      <span className="text-[11px] font-semibold text-[#17172A]">{day.total}</span>
                      <div className="w-full max-w-[36px] flex flex-col justify-end h-28 bg-[#F7F8FC] rounded-t-lg overflow-hidden">
                        <div
                          className="w-full rounded-t-lg bg-[#6554E8] transition-all"
                          style={{ height: `${pct}%` }}
                          title={`${day.date}: ${day.total} runs (${day.completed} completed, ${day.failed} failed)`}
                        />
                      </div>
                      <span className="text-[10px] text-[#777B91] truncate w-full text-center">
                        {day.date.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Signal Distribution + Research Status */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Signal Distribution Donut */}
            <div className="rounded-2xl border border-[#E9EAF2] bg-white p-5 shadow-sm">
              <h2 className="text-base font-semibold text-[#17172A]">Signal Distribution</h2>
              <p className="text-xs text-[#777B91] mb-4">By deterministic 100-point score</p>

              <div className="flex items-center gap-6">
                <div
                  className="relative h-28 w-28 shrink-0 rounded-full flex items-center justify-center"
                  style={{
                    background:
                      totalSignals === 0
                        ? "#F0EEFF"
                        : `conic-gradient(#20A779 0% ${strongPct}%, #E9A23B ${strongPct}% ${
                            strongPct + modPct
                          }%, #DF5B66 ${strongPct + modPct}% 100%)`,
                  }}
                >
                  <div className="flex h-20 w-20 flex-col items-center justify-center rounded-full bg-white">
                    <span className="text-lg font-bold text-[#17172A]">{totalSignals}</span>
                    <span className="text-[10px] text-[#777B91]">Signals</span>
                  </div>
                </div>

                <div className="space-y-2 text-xs flex-1">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[#17172A]">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#20A779]" />
                      Strong (70+)
                    </span>
                    <span className="font-semibold text-[#17172A]">{dist.strong}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[#17172A]">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#E9A23B]" />
                      Moderate (45–69)
                    </span>
                    <span className="font-semibold text-[#17172A]">{dist.moderate}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[#17172A]">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#DF5B66]" />
                      Weak (&lt;45)
                    </span>
                    <span className="font-semibold text-[#17172A]">{dist.weak}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Research Status */}
            <div className="rounded-2xl border border-[#E9EAF2] bg-white p-5 shadow-sm">
              <h2 className="text-base font-semibold text-[#17172A]">Research Status</h2>
              <p className="text-xs text-[#777B91] mb-4">Run execution outcomes</p>
              <div className="space-y-3 text-xs">
                {[
                  { label: "Completed", value: analytics?.completed_runs ?? stats.completed_runs, color: "bg-[#20A779]" },
                  { label: "Running", value: analytics?.running_runs ?? 0, color: "bg-[#3C72E8]" },
                  { label: "Failed", value: analytics?.failed_runs ?? 0, color: "bg-[#DF5B66]" },
                  { label: "Pending", value: analytics?.pending_runs ?? 0, color: "bg-[#6554E8]" },
                ].map((item) => {
                  const total = Math.max(1, analytics?.total_runs ?? stats.total_runs);
                  const w = Math.round((item.value / total) * 100);
                  return (
                    <div key={item.label} className="space-y-1">
                      <div className="flex justify-between">
                        <span className="font-medium text-[#17172A]">{item.label}</span>
                        <span className="text-[#777B91]">{item.value}</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#F7F8FC] overflow-hidden">
                        <div className={`h-full rounded-full ${item.color}`} style={{ width: `${w}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Recent Activity Table */}
          <div className="rounded-2xl border border-[#E9EAF2] bg-white shadow-sm overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E9EAF2] px-5 py-4">
              <h2 className="text-base font-semibold text-[#17172A]">Recent Activity</h2>
              <Link
                to="/research-history"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#6554E8] hover:underline"
              >
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {stats.recent_activity.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No research activity yet"
                  description="Launch your first prospect research run to see real-time signals and outreach drafts."
                  action={
                    <Link
                      to="/research/new"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#6554E8] px-4 py-2 text-xs font-semibold text-white"
                    >
                      Start Research
                    </Link>
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-[#E9EAF2] text-xs">
                  <thead className="bg-[#F7F8FC] text-left font-semibold uppercase tracking-wider text-[#777B91]">
                    <tr>
                      <th className="px-4 py-3">Prospect</th>
                      <th className="px-4 py-3">Company</th>
                      <th className="px-4 py-3">Research Date</th>
                      <th className="px-4 py-3">Signal Score</th>
                      <th className="px-4 py-3">Research Status</th>
                      <th className="px-4 py-3">Draft Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E9EAF2]">
                    {stats.recent_activity.map((row) => (
                      <tr
                        key={row.run_id}
                        onClick={() =>
                          navigate(
                            row.status === "running" || row.status === "pending"
                              ? `/research/${row.run_id}/live`
                              : `/research/${row.run_id}/results`
                          )
                        }
                        className="cursor-pointer hover:bg-[#F7F8FC] transition-colors"
                      >
                        <td className="px-4 py-3 font-medium text-[#17172A]">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={row.prospect_name} size="sm" />
                            <span>{row.prospect_name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[#777B91]">{row.company_name}</td>
                        <td className="px-4 py-3 text-[#777B91] whitespace-nowrap">
                          {new Date(row.created_at).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3">
                          <ScoreIndicator score={row.top_signal_score} showLabel={false} />
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={row.status} />
                        </td>
                        <td className="px-4 py-3">
                          {row.draft_status ? (
                            <StatusBadge status={row.draft_status} />
                          ) : (
                            <span className="text-[#777B91]">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="font-medium text-[#6554E8]">Open</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right column: Notifications, AI Insights, Quick Actions */}
        <div className="space-y-6">
          {/* AI Research Insights */}
          <div className="rounded-2xl border border-[#E9EAF2] bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F0EEFF] text-[#6554E8]">
                <Zap className="h-4 w-4" />
              </div>
              <h2 className="text-base font-semibold text-[#17172A]">AI Research Insights</h2>
            </div>

            {stats.top_insight ? (
              <div className="space-y-3 rounded-xl bg-[#F7F8FC] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#17172A]">
                    {stats.top_insight.company_name}
                  </span>
                  <ScoreIndicator score={stats.top_insight.total_score} showLabel={false} />
                </div>
                <p className="text-xs text-[#17172A] font-medium">
                  {stats.top_insight.description}
                </p>
                {stats.top_insight.business_implication && (
                  <p className="text-xs text-[#777B91]">
                    {stats.top_insight.business_implication}
                  </p>
                )}
                <Link
                  to={`/research/${stats.top_insight.run_id}/results`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#6554E8] hover:underline"
                >
                  Inspect research result <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <p className="text-xs text-[#777B91]">
                Run research on a prospect to surface the strongest verified buying signal here.
              </p>
            )}
          </div>

          {/* Recent Notifications */}
          <div className="rounded-2xl border border-[#E9EAF2] bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <Bell className="h-4 w-4 text-[#6554E8]" />
              <h2 className="text-base font-semibold text-[#17172A]">Recent Notifications</h2>
            </div>

            {stats.recent_activity.length === 0 ? (
              <p className="text-xs text-[#777B91]">No recent events yet.</p>
            ) : (
              <div className="space-y-2.5">
                {stats.recent_activity.slice(0, 4).map((item) => (
                  <Link
                    key={item.run_id}
                    to={`/research/${item.run_id}/results`}
                    className="flex items-start justify-between gap-2 rounded-xl border border-[#E9EAF2] p-3 hover:bg-[#F7F8FC] text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#17172A] truncate">
                        {item.company_name} — {item.prospect_name}
                      </div>
                      <div className="text-[11px] text-[#777B91] mt-0.5">
                        {new Date(item.created_at).toLocaleString()}
                      </div>
                    </div>
                    <StatusBadge status={item.status} />
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Quick Actions */}
          <div className="rounded-2xl border border-[#E9EAF2] bg-white p-5 shadow-sm space-y-2.5">
            <h2 className="text-base font-semibold text-[#17172A] mb-3">Quick Actions</h2>
            <Link
              to="/prospects"
              className="flex items-center justify-between rounded-xl border border-[#E9EAF2] px-4 py-3 text-xs font-medium text-[#17172A] hover:bg-[#F7F8FC]"
            >
              <span className="inline-flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-[#6554E8]" />
                Add Prospect
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[#777B91]" />
            </Link>
            <Link
              to="/research/new"
              className="flex items-center justify-between rounded-xl border border-[#E9EAF2] px-4 py-3 text-xs font-medium text-[#17172A] hover:bg-[#F7F8FC]"
            >
              <span className="inline-flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#3C72E8]" />
                Start Research
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[#777B91]" />
            </Link>
            <Link
              to="/draft-reviews"
              className="flex items-center justify-between rounded-xl border border-[#E9EAF2] px-4 py-3 text-xs font-medium text-[#17172A] hover:bg-[#F7F8FC]"
            >
              <span className="inline-flex items-center gap-2">
                <FileCheck2 className="h-4 w-4 text-[#20A779]" />
                Review Drafts ({stats.pending_reviews})
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[#777B91]" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
