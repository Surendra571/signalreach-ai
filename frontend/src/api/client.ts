export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"
).replace(/\/$/, "");

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) {
        detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // ignore json parse error
    }
    throw new ApiError(detail, res.status);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export interface HealthStatus {
  status: "ok" | "degraded";
  database: "connected" | "disconnected";
  app_name: string;
  environment: string;
  timestamp: string;
  tavily_configured: boolean;
  claude_configured: boolean;
}

export interface Prospect {
  id: string;
  full_name: string;
  company_name: string;
  job_title: string;
  company_website: string;
  linkedin_url?: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  latest_run_id?: string | null;
  latest_run_status?: string | null;
  top_signal_score?: number | null;
  last_research_date?: string | null;
}

export interface ProspectCreate {
  full_name: string;
  company_name: string;
  job_title: string;
  company_website: string;
  linkedin_url?: string | null;
}

export interface SourceItem {
  id: string;
  research_run_id: string;
  title: string;
  url: string;
  publisher: string;
  published_at: string | null;
  retrieved_at: string;
  snippet: string;
  content_hash: string;
}

export interface ResearchEventItem {
  id: string;
  research_run_id: string;
  stage: string;
  status: string;
  message: string;
  progress: number;
  timestamp: string;
}

export interface ResearchRunSummary {
  id: string;
  prospect_id: string;
  status: string;
  current_stage: string;
  product_name: string;
  product_description: string;
  value_proposition: string;
  target_pain_points: string;
  is_demo: boolean;
  started_at: string | null;
  completed_at: string | null;
  error_message: string | null;
  created_at: string;
  prospect_name: string;
  company_name: string;
  sources_count: number;
  signals_count: number;
  top_signal_score: number | null;
  latest_draft_id: string | null;
  latest_draft_status: string | null;
}

export interface ResearchRunDetail {
  id: string;
  prospect_id: string;
  status: string;
  current_stage: string;
  product_name: string;
  product_description: string;
  value_proposition: string;
  target_pain_points: string;
  is_demo: boolean;
  started_at: string | null;
  completed_at: string | null;
  error_message: string | null;
  created_at: string;
  prospect_name: string;
  company_name: string;
  job_title: string;
  company_website: string;
  sources: SourceItem[];
  events: ResearchEventItem[];
  signals_count: number;
  latest_draft_id: string | null;
  latest_draft_status: string | null;
}

export interface SignalItem {
  id: string;
  research_run_id: string;
  source_id: string;
  signal_type: string;
  description: string;
  business_implication: string | null;
  relevance_score: number;
  freshness_score: number;
  credibility_score: number;
  specificity_score: number;
  total_score: number;
  score_explanation: Record<string, { score: number; max: number; reason?: string }>;
  evidence: string;
  created_at: string;
  source_title: string | null;
  source_url: string | null;
  source_publisher: string | null;
  source_published_at: string | null;
}

export interface ReviewActionItem {
  id: string;
  draft_id: string;
  action: string;
  previous_content: Record<string, unknown> | null;
  updated_content: Record<string, unknown> | null;
  reviewer: string;
  notes: string | null;
  created_at: string;
}

export interface OutreachDraft {
  id: string;
  research_run_id: string;
  subject: string;
  opening_line: string;
  body: string;
  personalization_explanation: string | null;
  selected_signal_ids: string[];
  verification_status: string;
  verification_notes: {
    issues?: string[];
    warnings?: string[];
    conflicts_detected?: string[];
    stale_signal_ids?: string[];
    missing_information?: string[];
  };
  review_status: string;
  created_at: string;
  updated_at: string;
  review_actions: ReviewActionItem[];
  prospect_name: string | null;
  company_name: string | null;
}

export interface DashboardStats {
  total_prospects: number;
  total_runs: number;
  completed_runs: number;
  qualified_signals: number;
  drafts_generated: number;
  pending_reviews: number;
  approved_drafts: number;
  recent_activity: Array<{
    run_id: string;
    prospect_name: string;
    company_name: string;
    status: string;
    current_stage: string;
    top_signal_score: number | null;
    draft_status: string | null;
    draft_id: string | null;
    is_demo: boolean;
    created_at: string;
  }>;
  top_insight: {
    run_id: string;
    prospect_name: string;
    company_name: string;
    signal_type: string;
    description: string;
    business_implication: string | null;
    total_score: number;
  } | null;
}

export interface AnalyticsResponse {
  days: number;
  total_prospects_researched: number;
  total_runs: number;
  completed_runs: number;
  failed_runs: number;
  running_runs: number;
  pending_runs: number;
  average_signal_score: number;
  strong_signal_percentage: number;
  signal_distribution: {
    strong: number;
    moderate: number;
    weak: number;
  };
  signal_categories: Array<{ category: string; count: number }>;
  drafts_generated: number;
  drafts_approved: number;
  drafts_rejected: number;
  drafts_pending: number;
  activity_over_time: Array<{
    date: string;
    total: number;
    completed: number;
    failed: number;
  }>;
}
