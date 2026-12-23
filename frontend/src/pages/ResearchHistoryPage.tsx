import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { researchService } from "../services/researchService";
import { PageHeader } from "../components/PageHeader";
import { SearchInput, Pagination } from "../components/SearchAndPagination";
import { StatusBadge } from "../components/StatusBadge";
import { ScoreIndicator } from "../components/ScoreIndicator";
import { Avatar } from "../components/Avatar";
import { EmptyState, ErrorState, LoadingState } from "../components/States";
import { useToast } from "../components/ToastNotification";

const PAGE_SIZE = 10;

export function ResearchHistoryPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState<"all" | "7" | "30">("all");
  const [signalFilter, setSignalFilter] = useState("all");
  const [companyFilter, setCompanyFilter] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "score">("newest");
  const [page, setPage] = useState(1);

  const { data: runs, isLoading, error, refetch } = useQuery({
    queryKey: ["research-history", search, statusFilter],
    queryFn: ({ signal }) =>
      researchService.listRuns({ search, status: statusFilter }, signal),
  });

  const retryMutation = useMutation({
    mutationFn: researchService.retryRun,
    onSuccess: () => {
      showToast("Research retry queued.", "info");
      queryClient.invalidateQueries({ queryKey: ["research-history"] });
    },
    onError: (err) => showToast((err as Error).message, "error"),
  });

  const filtered = useMemo(() => {
    let list = [...(runs || [])];
    if (dateFilter !== "all") {
      const cutoff = Date.now() - Number(dateFilter) * 24 * 60 * 60 * 1000;
      list = list.filter((r) => new Date(r.created_at).getTime() >= cutoff);
    }
    if (companyFilter.trim()) {
      const q = companyFilter.toLowerCase();
      list = list.filter((r) => r.company_name.toLowerCase().includes(q));
    }
    if (signalFilter === "strong") {
      list = list.filter((r) => (r.top_signal_score ?? 0) >= 70);
    } else if (signalFilter === "moderate") {
      list = list.filter(
        (r) => (r.top_signal_score ?? 0) >= 45 && (r.top_signal_score ?? 0) < 70
      );
    } else if (signalFilter === "weak") {
      list = list.filter((r) => r.top_signal_score !== null && (r.top_signal_score ?? 0) < 45);
    }

    if (sortBy === "score") {
      list.sort((a, b) => (b.top_signal_score ?? -1) - (a.top_signal_score ?? -1));
    }
    return list;
  }, [runs, dateFilter, companyFilter, signalFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Research History"
        subtitle="Audit all prospect research runs, collected sources, signal scores, and draft statuses."
      />

      <div className="rounded-2xl border border-[#E9EAF2] bg-white p-4 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search prospect or company..."
            className="lg:col-span-2"
          />
          <input
            type="text"
            value={companyFilter}
            onChange={(e) => {
              setCompanyFilter(e.target.value);
              setPage(1);
            }}
            placeholder="Filter company..."
            className="rounded-xl border border-[#E9EAF2] px-3 py-2 text-xs text-[#17172A] focus:border-[#6554E8] focus:outline-none"
          />
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[#E9EAF2] bg-white px-3 py-2 text-xs font-medium text-[#17172A]"
          >
            <option value="all">Status: All</option>
            <option value="completed">Completed</option>
            <option value="needs_review">Needs Review</option>
            <option value="insufficient_evidence">Insufficient Evidence</option>
            <option value="running">Running</option>
            <option value="failed">Failed</option>
          </select>
          <select
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value as "all" | "7" | "30");
              setPage(1);
            }}
            className="rounded-xl border border-[#E9EAF2] bg-white px-3 py-2 text-xs font-medium text-[#17172A]"
          >
            <option value="all">Date: All time</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={signalFilter}
              onChange={(e) => setSignalFilter(e.target.value)}
              className="rounded-full border border-[#E9EAF2] bg-[#F7F8FC] px-3 py-1.5 font-medium text-[#17172A]"
            >
              <option value="all">Signal Strength: All</option>
              <option value="strong">Strong (70+)</option>
              <option value="moderate">Moderate (45–69)</option>
              <option value="weak">Weak (&lt;45)</option>
            </select>
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "newest" | "score")}
            className="rounded-xl border border-[#E9EAF2] bg-white px-3 py-1.5 font-medium text-[#17172A]"
          >
            <option value="newest">Sort: Newest</option>
            <option value="score">Sort: Highest Signal Score</option>
          </select>
        </div>
      </div>

      {isLoading && <LoadingState message="Loading research history..." />}
      {error && <ErrorState message={(error as Error).message} onRetry={() => refetch()} />}

      {!isLoading && !error && paged.length === 0 && (
        <EmptyState
          title="No research runs found"
          description="Try clearing filters or start a new prospect research run."
        />
      )}

      {!isLoading && !error && paged.length > 0 && (
        <div className="rounded-2xl border border-[#E9EAF2] bg-white shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#E9EAF2] text-xs">
              <thead className="bg-[#F7F8FC] text-left font-semibold uppercase tracking-wider text-[#777B91]">
                <tr>
                  <th className="px-4 py-3">Prospect</th>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">Run ID</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3">Completed</th>
                  <th className="px-4 py-3">Sources</th>
                  <th className="px-4 py-3">Signals</th>
                  <th className="px-4 py-3">Score</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9EAF2]">
                {paged.map((run) => (
                  <tr key={run.id} className="hover:bg-[#F7F8FC] transition-colors">
                    <td className="px-4 py-3 font-medium text-[#17172A]">
                      <div className="flex items-center gap-2">
                        <Avatar name={run.prospect_name} size="sm" />
                        <span>{run.prospect_name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#777B91]">{run.company_name}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#777B91]">
                      {run.id.slice(0, 8)}
                    </td>
                    <td className="px-4 py-3 text-[#777B91] whitespace-nowrap">
                      {new Date(run.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-[#777B91] whitespace-nowrap">
                      {run.completed_at
                        ? new Date(run.completed_at).toLocaleDateString()
                        : "—"}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#17172A]">
                      {run.sources_count}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#17172A]">
                      {run.signals_count}
                    </td>
                    <td className="px-4 py-3">
                      <ScoreIndicator score={run.top_signal_score} showLabel={false} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={run.status} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      <Link
                        to={`/research/${run.id}/results`}
                        className="font-semibold text-[#6554E8] hover:underline"
                      >
                        Results
                      </Link>
                      <Link
                        to={`/research/${run.id}/live`}
                        className="font-medium text-[#3C72E8] hover:underline"
                      >
                        Timeline
                      </Link>
                      {run.status === "failed" && (
                        <button
                          type="button"
                          onClick={() => retryMutation.mutate(run.id)}
                          className="inline-flex items-center gap-1 font-medium text-[#E9A23B] hover:underline"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Retry
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
