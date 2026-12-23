import {
  API_BASE_URL,
  ResearchRunDetail,
  ResearchRunSummary,
  SignalItem,
  request,
} from "../api/client";

export interface StartResearchPayload {
  prospect_id: string;
  product_name: string;
  product_description: string;
  value_proposition: string;
  target_pain_points: string;
}

export const researchService = {
  startRun: (payload: StartResearchPayload) =>
    request<ResearchRunSummary>("/api/research/run", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  retryRun: (runId: string) =>
    request<ResearchRunSummary>(`/api/research/${runId}/retry`, {
      method: "POST",
    }),
  listRuns: (params?: { search?: string; status?: string }, signal?: AbortSignal) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set("search", params.search);
    if (params?.status && params.status !== "all") qs.set("status", params.status);
    const query = qs.toString();
    return request<ResearchRunSummary[]>(`/api/research${query ? `?${query}` : ""}`, { signal });
  },
  getRun: (runId: string) => request<ResearchRunDetail>(`/api/research/${runId}`),
  getSignals: (runId: string) => request<SignalItem[]>(`/api/research/${runId}/signals`),
  getEventsUrl: (runId: string) => `${API_BASE_URL}/api/research/${runId}/events`,
};
