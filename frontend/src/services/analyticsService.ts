import { AnalyticsResponse, DashboardStats, request } from "../api/client";

export const analyticsService = {
  getDashboardStats: () => request<DashboardStats>("/api/dashboard/stats"),
  getAnalytics: (days: number = 30) => request<AnalyticsResponse>(`/api/analytics?days=${days}`),
};
