import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import {
  CheckCircle2,
  Circle,
  AlertTriangle,
  XCircle,
  RefreshCw,
  ArrowRight,
  Loader2,
  WifiOff,
} from "lucide-react";
import { ResearchEventItem } from "../api/client";
import { researchService } from "../services/researchService";
import { StatusBadge } from "../components/StatusBadge";
import { PageHeader } from "../components/PageHeader";
import { ErrorState, LoadingState } from "../components/States";

const STAGES = [
  { key: "prospect_validation", label: "1. Initialising research & validating prospect" },
  { key: "company_identification", label: "2. Identifying company & domain" },
  { key: "web_research", label: "3. Generating queries & searching Tavily" },
  { key: "source_collection", label: "4. Collecting & deduplicating sources" },
  { key: "signal_extraction", label: "5. Extracting buying signals using Claude" },
  { key: "signal_scoring", label: "6. Calculating deterministic signal scores" },
  { key: "outreach_generation", label: "7. Selecting opportunity & generating outreach" },
  { key: "evidence_verification", label: "8. Verifying claims against source evidence" },
  { key: "final_review_preparation", label: "9. Saving results & preparing human review" },
];

const TERMINAL_STATUSES = ["completed", "failed", "insufficient_evidence", "needs_review"];

export function LiveResearchRunPage() {
  const { runId } = useParams<{ runId: string }>();
  const queryClient = useQueryClient();
  const [liveEvents, setLiveEvents] = useState<ResearchEventItem[]>([]);
  const [reconnecting, setReconnecting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);

  const { data: run, isLoading, error, refetch } = useQuery({
    queryKey: ["research-run", runId],
    queryFn: () => researchService.getRun(runId!),
    enabled: Boolean(runId),
  });

  useEffect(() => {
    if (run?.events) {
      setLiveEvents(run.events);
    }
  }, [run?.events]);

  useEffect(() => {
    if (!runId) return;
    if (run && TERMINAL_STATUSES.includes(run.status)) {
      return;
    }

    let closed = false;
    let source: EventSource | null = null;
    let reconnectTimer: number | undefined;

    const connect = () => {
      if (closed) return;
      source = new EventSource(researchService.getEventsUrl(runId));

      source.onopen = () => {
        setReconnecting(false);
      };

      source.addEventListener("stage_update", (ev) => {
        try {
          const parsed = JSON.parse((ev as MessageEvent).data);
          setLiveEvents((prev) => {
            if (prev.some((item) => item.id === parsed.id)) return prev;
            return [
              ...prev,
              {
                id: parsed.id,
                research_run_id: runId,
                stage: parsed.stage,
                status: parsed.status,
                message: parsed.message,
                progress: parsed.progress,
                timestamp: parsed.timestamp,
              },
            ];
          });
        } catch {
          // ignore malformed event
        }
      });

      source.addEventListener("run_complete", () => {
        source?.close();
        setReconnecting(false);
        refetch();
        queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
        queryClient.invalidateQueries({ queryKey: ["research-history"] });
      });

      source.onerror = () => {
        source?.close();
        if (!closed) {
          setReconnecting(true);
          refetch();
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
    };

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      source?.close();
    };
  }, [runId, run?.status, refetch, queryClient]);

  async function handleRetry() {
    if (!runId) return;
    setRetrying(true);
    setRetryError(null);
    try {
      await researchService.retryRun(runId);
      await refetch();
    } catch (err) {
      setRetryError((err as Error).message);
    } finally {
      setRetrying(false);
    }
  }

  if (isLoading) return <LoadingState message="Loading live research execution..." />;
  if (error || !run) {
    return (
      <ErrorState
        message={`Failed to load research run: ${(error as Error)?.message || "Not found"}`}
        onRetry={() => refetch()}
      />
    );
  }

  const latestByStage = new Map<string, ResearchEventItem>();
  for (const ev of liveEvents) {
    latestByStage.set(ev.stage, ev);
  }

  const latestEvent = liveEvents[liveEvents.length - 1];
  const progress = latestEvent?.progress ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${run.prospect_name} — ${run.company_name}`}
        subtitle={`Run ID: ${run.id} • Started: ${
          run.started_at ? new Date(run.started_at).toLocaleString() : new Date(run.created_at).toLocaleString()
        }`}
        actions={
          <>
            <StatusBadge status={run.status} />
            {run.status === "failed" && (
              <button
                type="button"
                onClick={handleRetry}
                disabled={retrying}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#6554E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5342d6] disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {retrying ? "Retrying..." : "Retry Research"}
              </button>
            )}
            <Link
              to={`/research/${run.id}/results`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9EAF2] bg-white px-4 py-2 text-xs font-semibold text-[#17172A] hover:bg-[#F7F8FC]"
            >
              View Results
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            {run.latest_draft_id && (
              <Link
                to={`/drafts/${run.latest_draft_id}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#6554E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5342d6]"
              >
                Review Draft
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </>
        }
      />

      {reconnecting && (
        <div className="flex items-center gap-2 rounded-2xl border border-[#E9A23B]/30 bg-[#E9A23B]/10 p-3 text-xs font-medium text-[#B47417]">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>SSE connection interrupted. Reconnecting and recovering persisted run events...</span>
        </div>
      )}

      {retryError && <ErrorState message={retryError} />}

      {run.error_message && (
        <div className="rounded-2xl border border-[#DF5B66]/30 bg-[#DF5B66]/5 p-4 text-xs text-[#DF5B66] flex items-start gap-2.5">
          <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">Execution Error</div>
            <div className="mt-0.5">{run.error_message}</div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main workflow timeline */}
        <div className="lg:col-span-2 rounded-2xl border border-[#E9EAF2] bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-[#17172A]">Workflow Execution Timeline</h2>
            <span className="text-xs font-semibold text-[#6554E8]">{progress}%</span>
          </div>

          <div className="h-2 w-full rounded-full bg-[#F0EEFF] mb-6 overflow-hidden">
            <div
              className={`h-full transition-all ${
                run.status === "failed" ? "bg-[#DF5B66]" : "bg-[#6554E8]"
              }`}
              style={{ width: `${Math.min(100, Math.max(2, progress))}%` }}
            />
          </div>

          <div className="space-y-2.5">
            {STAGES.map((st) => {
              const ev = latestByStage.get(st.key);
              const isCurrent = run.current_stage === st.key && run.status === "running";
              const stStatus = ev?.status;

              let icon = <Circle className="h-4 w-4 text-[#E9EAF2] shrink-0" />;
              let stateLabel = "Pending";
              if (stStatus === "failed") {
                icon = <XCircle className="h-4 w-4 text-[#DF5B66] shrink-0" />;
                stateLabel = "Failed";
              } else if (
                stStatus === "warning" ||
                stStatus === "insufficient_evidence" ||
                stStatus === "needs_review"
              ) {
                icon = <AlertTriangle className="h-4 w-4 text-[#E9A23B] shrink-0" />;
                stateLabel = "Warning";
              } else if (stStatus === "completed") {
                icon = <CheckCircle2 className="h-4 w-4 text-[#20A779] shrink-0" />;
                stateLabel = "Completed";
              } else if (isCurrent || stStatus === "in_progress") {
                icon = <Loader2 className="h-4 w-4 animate-spin text-[#3C72E8] shrink-0" />;
                stateLabel = "Running";
              }

              return (
                <div
                  key={st.key}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 ${
                    isCurrent
                      ? "border-[#6554E8]/40 bg-[#F0EEFF]/40"
                      : "border-[#E9EAF2] bg-white"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5">{icon}</div>
                    <div>
                      <div className="text-xs font-semibold text-[#17172A]">{st.label}</div>
                      {ev?.message ? (
                        <div className="text-xs text-[#777B91] mt-0.5">{ev.message}</div>
                      ) : (
                        <div className="text-[11px] text-[#777B91] mt-0.5">{stateLabel}</div>
                      )}
                    </div>
                  </div>
                  {ev?.timestamp && (
                    <span className="text-[11px] text-[#777B91] whitespace-nowrap">
                      {new Date(ev.timestamp).toLocaleTimeString()}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Live activity panel */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#E9EAF2] bg-white p-5 shadow-sm space-y-3 text-xs">
            <h2 className="text-base font-semibold text-[#17172A]">Live Metrics</h2>
            <div className="flex justify-between">
              <span className="text-[#777B91]">Current stage</span>
              <span className="font-semibold text-[#17172A] capitalize">
                {run.current_stage.replace(/_/g, " ")}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#777B91]">Sources collected</span>
              <span className="font-semibold text-[#17172A]">{run.sources.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#777B91]">Signals identified</span>
              <span className="font-semibold text-[#17172A]">{run.signals_count}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[#777B91]">Draft status</span>
              {run.latest_draft_status ? (
                <StatusBadge status={run.latest_draft_status} />
              ) : (
                <span className="text-[#777B91]">Pending</span>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E9EAF2] bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-[#17172A] mb-3">Activity Stream</h2>
            <div className="max-h-80 overflow-y-auto space-y-2.5 text-xs">
              {liveEvents.length === 0 ? (
                <div className="text-[#777B91]">Waiting for backend SSE events...</div>
              ) : (
                liveEvents.map((ev) => (
                  <div key={ev.id} className="border-l-2 border-[#6554E8]/40 pl-3 py-0.5">
                    <div className="font-semibold text-[#17172A] capitalize">
                      {ev.stage.replace(/_/g, " ")} • {ev.status}
                    </div>
                    <div className="text-[#777B91] mt-0.5">{ev.message}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
