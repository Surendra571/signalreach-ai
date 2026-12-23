import { FormEvent, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { API_BASE_URL } from "../api/client";
import { LocalUserPreferences, settingsService } from "../services/settingsService";
import { PageHeader } from "../components/PageHeader";
import { StatusBadge } from "../components/StatusBadge";
import { ErrorState, LoadingState } from "../components/States";
import { useToast } from "../components/ToastNotification";

type TabKey = "profile" | "research" | "integrations" | "application";

export function SettingsPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<TabKey>("integrations");
  const [prefs, setPrefs] = useState<LocalUserPreferences>(() => settingsService.getPreferences());

  const {
    data: health,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["health"],
    queryFn: settingsService.getHealth,
  });

  function handleSavePrefs(e: FormEvent) {
    e.preventDefault();
    settingsService.savePreferences(prefs);
    showToast("Preferences saved.", "success");
  }

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Manage your profile, research defaults, and live backend integration health."
      />

      <div className="flex flex-wrap gap-2 border-b border-[#E9EAF2] pb-3">
        {[
          { key: "profile", label: "Profile" },
          { key: "research", label: "Research Preferences" },
          { key: "integrations", label: "Integrations" },
          { key: "application", label: "Application" },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key as TabKey)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              tab === item.key
                ? "bg-[#F0EEFF] text-[#6554E8]"
                : "text-[#777B91] hover:bg-white hover:text-[#17172A]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "profile" && (
        <form
          onSubmit={handleSavePrefs}
          className="rounded-2xl border border-[#E9EAF2] bg-white p-6 shadow-sm space-y-4 text-xs"
        >
          <h2 className="text-base font-semibold text-[#17172A]">SDR Profile</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-[#17172A] mb-1">Full Name</label>
              <input
                type="text"
                value={prefs.name}
                onChange={(e) => setPrefs({ ...prefs, name: e.target.value })}
                className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-medium text-[#17172A] mb-1">Email</label>
              <input
                type="email"
                value={prefs.email}
                onChange={(e) => setPrefs({ ...prefs, email: e.target.value })}
                className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#6554E8] px-4 py-2 font-semibold text-white"
          >
            <Save className="h-3.5 w-3.5" />
            Save Profile
          </button>
        </form>
      )}

      {tab === "research" && (
        <form
          onSubmit={handleSavePrefs}
          className="rounded-2xl border border-[#E9EAF2] bg-white p-6 shadow-sm space-y-4 text-xs"
        >
          <h2 className="text-base font-semibold text-[#17172A]">Default Research Preferences</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-[#17172A] mb-1">Default Product Name</label>
              <input
                type="text"
                value={prefs.defaultProduct}
                onChange={(e) => setPrefs({ ...prefs, defaultProduct: e.target.value })}
                className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-medium text-[#17172A] mb-1">Default Outreach Tone</label>
              <select
                value={prefs.defaultTone}
                onChange={(e) =>
                  setPrefs({
                    ...prefs,
                    defaultTone: e.target.value as LocalUserPreferences["defaultTone"],
                  })
                }
                className="w-full rounded-xl border border-[#E9EAF2] bg-white px-3 py-2 text-sm"
              >
                <option value="Professional">Professional</option>
                <option value="Friendly">Friendly</option>
                <option value="Consultative">Consultative</option>
                <option value="Direct">Direct</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium text-[#17172A] mb-1">
              Default Product Description
            </label>
            <textarea
              rows={3}
              value={prefs.defaultProductDescription}
              onChange={(e) =>
                setPrefs({ ...prefs, defaultProductDescription: e.target.value })
              }
              className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#6554E8] px-4 py-2 font-semibold text-white"
          >
            <Save className="h-3.5 w-3.5" />
            Save Defaults
          </button>
        </form>
      )}

      {tab === "integrations" && (
        <div className="rounded-2xl border border-[#E9EAF2] bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#17172A]">Live Backend & AI Status</h2>
              <p className="text-xs text-[#777B91] mt-0.5">
                API Endpoint: <code className="rounded bg-[#F7F8FC] px-1.5 py-0.5">{API_BASE_URL}</code>
              </p>
            </div>
          </div>

          {isLoading && <LoadingState message="Checking backend integrations..." />}
          {error && <ErrorState message={(error as Error).message} onRetry={() => refetch()} />}

          {health && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="flex items-center justify-between rounded-xl bg-[#F7F8FC] p-4">
                <span className="font-medium text-[#17172A]">Backend API</span>
                <StatusBadge status={health.status === "ok" ? "completed" : "failed"} />
              </div>
              <div className="flex items-center justify-between rounded-xl bg-[#F7F8FC] p-4">
                <span className="font-medium text-[#17172A]">PostgreSQL Database</span>
                <StatusBadge
                  status={health.database === "connected" ? "completed" : "failed"}
                />
              </div>
              <div className="flex items-center justify-between rounded-xl bg-[#F7F8FC] p-4">
                <span className="font-medium text-[#17172A]">Tavily Search API Key</span>
                <StatusBadge status={health.tavily_configured ? "completed" : "needs_review"} />
              </div>
              <div className="flex items-center justify-between rounded-xl bg-[#F7F8FC] p-4">
                <span className="font-medium text-[#17172A]">Claude API Key</span>
                <StatusBadge status={health.claude_configured ? "completed" : "needs_review"} />
              </div>
            </div>
          )}

          <p className="text-[11px] text-[#777B91]">
            API credentials are stored exclusively in backend environment variables and are never
            exposed to the browser.
          </p>
        </div>
      )}

      {tab === "application" && (
        <div className="rounded-2xl border border-[#E9EAF2] bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-base font-semibold text-[#17172A]">
            Deterministic Scoring Rubric (100 Points)
          </h2>
          <ul className="space-y-2 text-xs text-[#777B91] list-disc pl-5">
            <li>
              <strong className="text-[#17172A]">Product Relevance (max 40):</strong> Pain-point and
              value-proposition alignment.
            </li>
            <li>
              <strong className="text-[#17172A]">Freshness (max 25):</strong> ≤30d (25), 31–90d (20),
              91–180d (14), 181–365d (8), &gt;365d (3), Unknown publication date (10).
            </li>
            <li>
              <strong className="text-[#17172A]">Source Credibility (max 20):</strong> Tier-1
              press/SEC (20), Official company domain (18), Tier-2 platforms (14), General web (10).
            </li>
            <li>
              <strong className="text-[#17172A]">Specificity (max 15):</strong> Concrete metrics,
              dates, and named initiatives.
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}
