import { OutreachDraft, request } from "../api/client";

export const draftService = {
  list: (reviewStatus?: string) =>
    request<OutreachDraft[]>(
      `/api/drafts${
        reviewStatus && reviewStatus !== "all"
          ? `?review_status=${encodeURIComponent(reviewStatus)}`
          : ""
      }`
    ),
  get: (draftId: string) => request<OutreachDraft>(`/api/drafts/${draftId}`),
  generate: (payload: { research_run_id: string; reviewer_notes?: string }) =>
    request<OutreachDraft>("/api/drafts/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  update: (
    draftId: string,
    payload: {
      subject?: string;
      opening_line?: string;
      body?: string;
      reviewer?: string;
      notes?: string;
    }
  ) =>
    request<OutreachDraft>(`/api/drafts/${draftId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  approve: (draftId: string, payload?: { reviewer?: string; notes?: string }) =>
    request<OutreachDraft>(`/api/drafts/${draftId}/approve`, {
      method: "POST",
      body: JSON.stringify(payload || { reviewer: "human_reviewer" }),
    }),
  reject: (draftId: string, payload?: { reviewer?: string; notes?: string }) =>
    request<OutreachDraft>(`/api/drafts/${draftId}/reject`, {
      method: "POST",
      body: JSON.stringify(payload || { reviewer: "human_reviewer" }),
    }),
};
