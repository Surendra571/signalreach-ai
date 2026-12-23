import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { draftService } from "../services/draftService";
import { PageHeader } from "../components/PageHeader";
import { StatusBadge } from "../components/StatusBadge";
import { Avatar } from "../components/Avatar";
import { EmptyState, ErrorState, LoadingState } from "../components/States";

export function DraftReviewsPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<string>("all");

  const { data: drafts, isLoading, error, refetch } = useQuery({
    queryKey: ["drafts", "all"],
    queryFn: () => draftService.list("all"),
  });

  const counts = useMemo(() => {
    const list = drafts || [];
    return {
      pending: list.filter((d) => ["generated", "needs_review"].includes(d.review_status)).length,
      approved: list.filter((d) => d.review_status === "approved").length,
      rejected: list.filter((d) => d.review_status === "rejected").length,
    };
  }, [drafts]);

  const filtered = useMemo(() => {
    const list = drafts || [];
    if (filter === "pending") {
      return list.filter((d) => ["generated", "needs_review"].includes(d.review_status));
    }
    if (filter === "approved") return list.filter((d) => d.review_status === "approved");
    if (filter === "rejected") return list.filter((d) => d.review_status === "rejected");
    if (filter === "attention") {
      return list.filter((d) =>
        ["flagged", "conflicting_evidence", "insufficient_evidence"].includes(d.verification_status)
      );
    }
    return list;
  }, [drafts, filter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Draft Reviews"
        subtitle="Human-in-the-loop review queue. Drafts are never sent automatically."
        actions={
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-[#E9A23B]/15 px-3 py-1 font-semibold text-[#B47417]">
              Pending: {counts.pending}
            </span>
            <span className="rounded-full bg-[#20A779]/10 px-3 py-1 font-semibold text-[#20A779]">
              Approved: {counts.approved}
            </span>
            <span className="rounded-full bg-[#DF5B66]/10 px-3 py-1 font-semibold text-[#DF5B66]">
              Rejected: {counts.rejected}
            </span>
          </div>
        }
      />

      {/* Filter bar */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: "all", label: "All Drafts" },
          { key: "pending", label: "Pending" },
          { key: "approved", label: "Approved" },
          { key: "rejected", label: "Rejected" },
          { key: "attention", label: "Needs Attention" },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
              filter === tab.key
                ? "border-[#6554E8] bg-[#F0EEFF] text-[#6554E8]"
                : "border-[#E9EAF2] bg-white text-[#777B91] hover:text-[#17172A]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading && <LoadingState message="Loading outreach drafts..." />}
      {error && <ErrorState message={(error as Error).message} onRetry={() => refetch()} />}

      {!isLoading && !error && filtered.length === 0 && (
        <EmptyState
          title="No drafts in this queue"
          description="Run prospect research to generate evidence-grounded outreach drafts for review."
        />
      )}

      {!isLoading && !error && filtered.length > 0 && (
        <div className="rounded-2xl border border-[#E9EAF2] bg-white shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#E9EAF2] text-xs">
              <thead className="bg-[#F7F8FC] text-left font-semibold uppercase tracking-wider text-[#777B91]">
                <tr>
                  <th className="px-4 py-3">Prospect</th>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Created Date</th>
                  <th className="px-4 py-3">Verification</th>
                  <th className="px-4 py-3">Review Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9EAF2]">
                {filtered.map((d) => {
                  const needsAttention = [
                    "flagged",
                    "conflicting_evidence",
                    "insufficient_evidence",
                  ].includes(d.verification_status);
                  return (
                    <tr
                      key={d.id}
                      onClick={() => navigate(`/drafts/${d.id}`)}
                      className={`cursor-pointer transition-colors hover:bg-[#F7F8FC] ${
                        needsAttention ? "bg-[#E9A23B]/5" : ""
                      }`}
                    >
                      <td className="px-4 py-3 font-medium text-[#17172A]">
                        <div className="flex items-center gap-2">
                          <Avatar name={d.prospect_name || "Prospect"} size="sm" />
                          <span>{d.prospect_name || "Prospect"}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[#777B91]">{d.company_name || "—"}</td>
                      <td className="px-4 py-3 text-[#17172A] max-w-xs truncate">
                        <div className="flex items-center gap-1.5">
                          {needsAttention && (
                            <AlertTriangle className="h-3.5 w-3.5 text-[#E9A23B] shrink-0" />
                          )}
                          <span className="truncate">{d.subject}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[#777B91] whitespace-nowrap">
                        {new Date(d.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={d.verification_status} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={d.review_status} />
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[#6554E8]">
                        Review
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
