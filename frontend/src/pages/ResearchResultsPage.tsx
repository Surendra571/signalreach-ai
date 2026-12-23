import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  FileText,
  Sparkles,
  Zap,
} from "lucide-react";
import { researchService } from "../services/researchService";
import { draftService } from "../services/draftService";
import { StatusBadge } from "../components/StatusBadge";
import { ScoreIndicator } from "../components/ScoreIndicator";
import { SignalCard, SourceCard } from "../components/EvidenceCards";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "../components/States";
import { useToast } from "../components/ToastNotification";

export function ResearchResultsPage() {
  const { runId } = useParams<{ runId: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const {
    data: run,
    isLoading: runLoading,
    error: runError,
    refetch,
  } = useQuery({
    queryKey: ["research-run", runId],
    queryFn: () => researchService.getRun(runId!),
    enabled: Boolean(runId),
  });

  const { data: signals, isLoading: signalsLoading } = useQuery({
    queryKey: ["run-signals", runId],
    queryFn: () => researchService.getSignals(runId!),
    enabled: Boolean(runId),
  });

  const generateMutation = useMutation({
    mutationFn: () => draftService.generate({ research_run_id: runId! }),
    onSuccess: (draft) => {
      showToast("Outreach draft generated.", "success");
      navigate(`/drafts/${draft.id}`);
    },
    onError: (err) => showToast((err as Error).message, "error"),
  });

  if (runLoading || signalsLoading) {
    return <LoadingState message="Loading research results and evidence..." />;
  }

  if (runError || !run) {
    return (
      <ErrorState
        message={`Failed to load research results: ${(runError as Error)?.message || "Not found"}`}
        onRetry={() => refetch()}
      />
    );
  }

  const topSignal = signals && signals.length > 0 ? signals[0] : null;
  const overallScore = topSignal?.total_score ?? null;
  const unknownDateCount = run.sources.filter((s) => !s.published_at).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${run.prospect_name} — ${run.company_name}`}
        subtitle={`${run.job_title} • ${
          run.completed_at
            ? `Completed ${new Date(run.completed_at).toLocaleString()}`
            : `Created ${new Date(run.created_at).toLocaleString()}`
        }`}
        actions={
          <>
            <StatusBadge status={run.status} />
            <ScoreIndicator score={overallScore} />
            <Link
              to="/prospects"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9EAF2] bg-white px-3.5 py-2 text-xs font-medium text-[#17172A] hover:bg-[#F7F8FC]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Return to Prospects
            </Link>
            {run.latest_draft_id ? (
              <Link
                to={`/drafts/${run.latest_draft_id}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#6554E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5342d6]"
              >
                <FileText className="h-3.5 w-3.5" />
                Open Draft Review
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => generateMutation.mutate()}
                disabled={generateMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#6554E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5342d6] disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {generateMutation.isPending ? "Generating..." : "Generate Outreach Draft"}
              </button>
            )}
          </>
        }
      />

      {/* Summary & Strongest Opportunity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-[#E9EAF2] bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-[#6554E8]" />
            <h2 className="text-base font-semibold text-[#17172A]">Research Summary & Opportunity</h2>
          </div>
          {topSignal ? (
            <div className="space-y-2 text-xs">
              <p className="text-sm font-medium text-[#17172A]">{topSignal.description}</p>
              {topSignal.business_implication && (
                <p className="text-[#777B91]">
                  <span className="font-semibold text-[#17172A]">Recommended outreach angle:</span>{" "}
                  {topSignal.business_implication}
                </p>
              )}
              <div className="pt-1 text-[#777B91]">
                Based on {run.sources.length} collected public sources and {signals?.length || 0}{" "}
                scored signals for <strong>{run.product_name}</strong>.
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#777B91]">
              {run.sources.length} sources were inspected, but no verifiable buying signals met the
              evidence threshold.
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-[#E9EAF2] bg-white p-5 shadow-sm space-y-2.5 text-xs">
          <h2 className="text-base font-semibold text-[#17172A]">Evidence Quality</h2>
          <div className="flex justify-between">
            <span className="text-[#777B91]">Sources collected</span>
            <span className="font-semibold text-[#17172A]">{run.sources.length}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#777B91]">Buying signals extracted</span>
            <span className="font-semibold text-[#17172A]">{signals?.length || 0}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#777B91]">Sources missing pub date</span>
            <span className="font-semibold text-[#17172A]">{unknownDateCount}</span>
          </div>
        </div>
      </div>

      {/* Conflict & Freshness Warnings */}
      {(run.status === "insufficient_evidence" ||
        run.status === "needs_review" ||
        unknownDateCount > 0) && (
        <div className="rounded-2xl border border-[#E9A23B]/30 bg-[#E9A23B]/10 p-4 text-xs text-[#8A560D] space-y-1">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-[#E9A23B]" />
            Verification & Freshness Notices
          </div>
          {run.status === "insufficient_evidence" && (
            <p>
              Insufficient public evidence was found. SignalReach AI refused to fabricate signals or
              personalised outreach claims.
            </p>
          )}
          {run.status === "needs_review" && (
            <p>
              Verification flagged conflicting, stale, or high-risk claims that require explicit
              human review before approval.
            </p>
          )}
          {unknownDateCount > 0 && (
            <p>
              {unknownDateCount} source(s) lacked a verifiable publication date and received a
              conservative baseline freshness score (10/25).
            </p>
          )}
        </div>
      )}

      {/* Buying Signals */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-[#17172A]">
          Buying Signals ({signals?.length || 0})
        </h2>
        {!signals || signals.length === 0 ? (
          <EmptyState
            title="No verifiable buying signals extracted"
            description="No collected source provided strong enough evidence for a business signal."
          />
        ) : (
          <div className="space-y-3">
            {signals.map((sig) => (
              <SignalCard key={sig.id} signal={sig} />
            ))}
          </div>
        )}
      </div>

      {/* Sources */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-[#17172A]">
          Collected Public Sources ({run.sources.length})
        </h2>
        {run.sources.length === 0 ? (
          <EmptyState
            title="No sources collected"
            description="No public web sources were saved for this research run."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {run.sources.map((src) => (
              <SourceCard key={src.id} source={src} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
