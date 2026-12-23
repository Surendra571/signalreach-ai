import { HealthStatus, request } from "../api/client";

export interface LocalUserPreferences {
  name: string;
  email: string;
  defaultTone: "Professional" | "Friendly" | "Consultative" | "Direct";
  defaultProduct: string;
  defaultProductDescription: string;
  defaultCategories: string[];
  notificationsEnabled: boolean;
}

const PREFS_KEY = "signalreach_preferences_v1";

export const DEFAULT_PREFERENCES: LocalUserPreferences = {
  name: "Alex Morgan",
  email: "alex.morgan@company.com",
  defaultTone: "Consultative",
  defaultProduct: "SignalReach AI",
  defaultProductDescription:
    "AI-powered B2B prospect research and evidence-grounded personalised outreach platform.",
  defaultCategories: [
    "Company News",
    "Funding and Investment",
    "Hiring Activity",
    "Technology and Partnerships",
  ],
  notificationsEnabled: true,
};

export const settingsService = {
  getHealth: () => request<HealthStatus>("/api/health"),
  getPreferences: (): LocalUserPreferences => {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return DEFAULT_PREFERENCES;
      return { ...DEFAULT_PREFERENCES, ...JSON.parse(raw) };
    } catch {
      return DEFAULT_PREFERENCES;
    }
  },
  savePreferences: (prefs: LocalUserPreferences) => {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  },
};
