import { FormEvent, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, Rocket, Save } from "lucide-react";
import { prospectService } from "../services/prospectService";
import { researchService } from "../services/researchService";
import { settingsService } from "../services/settingsService";
import { PageHeader } from "../components/PageHeader";
import { useToast } from "../components/ToastNotification";

const RESEARCH_CATEGORIES = [
  "Company News",
  "Funding and Investment",
  "Hiring Activity",
  "Leadership Interviews",
  "Product Launches",
  "Business Expansion",
  "Technology and Partnerships",
];

const TONES = ["Professional", "Friendly", "Consultative", "Direct"] as const;

export function NewResearchPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const existingProspectId = searchParams.get("prospectId");
  const { showToast } = useToast();
  const prefs = settingsService.getPreferences();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");

  const [productName, setProductName] = useState(prefs.defaultProduct || "");
  const [productDescription, setProductDescription] = useState(prefs.defaultProductDescription || "");
  const [valueProposition, setValueProposition] = useState("");
  const [targetPainPoints, setTargetPainPoints] = useState("");
  const [tone, setTone] = useState<string>(prefs.defaultTone || "Consultative");
  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    prefs.defaultCategories || RESEARCH_CATEGORIES.slice(0, 4)
  );

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!existingProspectId) return;
    prospectService
      .get(existingProspectId)
      .then((match) => {
        const parts = match.full_name.trim().split(" ");
        setFirstName(parts[0] || "");
        setLastName(parts.slice(1).join(" ") || "");
        setCompanyName(match.company_name);
        setJobTitle(match.job_title);
        setCompanyWebsite(match.company_website);
        setLinkedinUrl(match.linkedin_url || "");
      })
      .catch(() => {
        // ignore prefill error
      });
  }, [existingProspectId]);

  function toggleCategory(cat: string) {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  }

  function validateProspectFields(): string | null {
    if (!companyName.trim()) return "Company name is required.";
    if (!firstName.trim() && !lastName.trim() && !jobTitle.trim()) {
      return "At least one prospect identifier (name or job title) is required.";
    }
    if (!jobTitle.trim() || !companyWebsite.trim()) {
      return "Job title and company website are required.";
    }
    return null;
  }

  async function ensureProspectId(): Promise<string> {
    if (existingProspectId) return existingProspectId;
    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim() || jobTitle.trim();
    const prospect = await prospectService.create({
      full_name: fullName,
      company_name: companyName.trim(),
      job_title: jobTitle.trim(),
      company_website: companyWebsite.trim(),
      linkedin_url: linkedinUrl.trim() || null,
    });
    return prospect.id;
  }

  async function handleSaveProspectOnly() {
    setError(null);
    const vErr = validateProspectFields();
    if (vErr) {
      setError(vErr);
      return;
    }
    setSubmitting(true);
    try {
      await ensureProspectId();
      showToast("Prospect saved.", "success");
      navigate("/prospects");
    } catch (err) {
      setError((err as Error).message || "Failed to save prospect.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const vErr = validateProspectFields();
    if (vErr) {
      setError(vErr);
      return;
    }
    if (
      !productName.trim() ||
      !productDescription.trim() ||
      !valueProposition.trim() ||
      !targetPainPoints.trim()
    ) {
      setError("Please complete all outreach context fields before starting research.");
      return;
    }

    setSubmitting(true);
    try {
      const prospectId = await ensureProspectId();
      const contextNotes = `Tone: ${tone}. Focus areas: ${selectedCategories.join(", ")}.`;
      const run = await researchService.startRun({
        prospect_id: prospectId,
        product_name: productName.trim(),
        product_description: productDescription.trim(),
        value_proposition: `${valueProposition.trim()} (${contextNotes})`,
        target_pain_points: targetPainPoints.trim(),
      });
      navigate(`/research/${run.id}/live`);
    } catch (err) {
      setError((err as Error).message || "Failed to start research run.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title="Start New Research"
        subtitle="Enter prospect details, outreach context, and research preferences to launch a live AI workflow."
      />

      {error && (
        <div className="rounded-2xl border border-[#DF5B66]/30 bg-[#DF5B66]/5 p-4 text-sm text-[#DF5B66] flex items-center gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section A — Prospect Information */}
        <section className="rounded-2xl border border-[#E9EAF2] bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-base font-semibold text-[#17172A]">Section A — Prospect Information</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-[#17172A] mb-1">First Name *</label>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="e.g. Sarah"
                className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2.5 text-sm focus:border-[#6554E8] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-medium text-[#17172A] mb-1">Last Name</label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="e.g. Chen"
                className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2.5 text-sm focus:border-[#6554E8] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-medium text-[#17172A] mb-1">Job Title *</label>
              <input
                type="text"
                required
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="e.g. VP of Finance Operations"
                className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2.5 text-sm focus:border-[#6554E8] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-medium text-[#17172A] mb-1">Company Name *</label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Ramp"
                className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2.5 text-sm focus:border-[#6554E8] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-medium text-[#17172A] mb-1">Company Website *</label>
              <input
                type="text"
                required
                value={companyWebsite}
                onChange={(e) => setCompanyWebsite(e.target.value)}
                placeholder="https://ramp.com"
                className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2.5 text-sm focus:border-[#6554E8] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-medium text-[#17172A] mb-1">
                LinkedIn Profile URL (Optional)
              </label>
              <input
                type="text"
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="https://www.linkedin.com/in/..."
                className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2.5 text-sm focus:border-[#6554E8] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Section B — Outreach Context */}
        <section className="rounded-2xl border border-[#E9EAF2] bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-base font-semibold text-[#17172A]">Section B — Outreach Context</h2>
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-[#17172A] mb-1">
                  Product or Service Name *
                </label>
                <input
                  type="text"
                  required
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="e.g. Zamp Automated Ops"
                  className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2.5 text-sm focus:border-[#6554E8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-medium text-[#17172A] mb-1">
                  Preferred Outreach Tone
                </label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full rounded-xl border border-[#E9EAF2] bg-white px-3 py-2.5 text-sm focus:border-[#6554E8] focus:outline-none"
                >
                  {TONES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block font-medium text-[#17172A] mb-1">Product Description *</label>
              <textarea
                required
                rows={2}
                value={productDescription}
                onChange={(e) => setProductDescription(e.target.value)}
                placeholder="Describe what your product does..."
                className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2.5 text-sm focus:border-[#6554E8] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-medium text-[#17172A] mb-1">Value Proposition *</label>
              <textarea
                required
                rows={2}
                value={valueProposition}
                onChange={(e) => setValueProposition(e.target.value)}
                placeholder="How does it help the prospect's team?"
                className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2.5 text-sm focus:border-[#6554E8] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-medium text-[#17172A] mb-1">
                Target Customer Problem *
              </label>
              <textarea
                required
                rows={2}
                value={targetPainPoints}
                onChange={(e) => setTargetPainPoints(e.target.value)}
                placeholder="e.g. manual reconciliation, scaling finance workflows, onboarding bottlenecks"
                className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2.5 text-sm focus:border-[#6554E8] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Section C — Research Preferences */}
        <section className="rounded-2xl border border-[#E9EAF2] bg-white p-6 shadow-sm space-y-3">
          <h2 className="text-base font-semibold text-[#17172A]">Section C — Research Preferences</h2>
          <p className="text-xs text-[#777B91]">
            Select the public-web signal categories to prioritise during research.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {RESEARCH_CATEGORIES.map((cat) => {
              const active = selectedCategories.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleCategory(cat)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "border-[#6554E8] bg-[#F0EEFF] text-[#6554E8]"
                      : "border-[#E9EAF2] bg-[#F7F8FC] text-[#777B91] hover:text-[#17172A]"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </section>

        <div className="flex flex-wrap justify-end gap-3">
          {!existingProspectId && (
            <button
              type="button"
              onClick={handleSaveProspectOnly}
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E9EAF2] bg-white px-5 py-2.5 text-xs font-semibold text-[#17172A] hover:bg-[#F7F8FC] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              Save Prospect
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-[#6554E8] px-6 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#5342d6] disabled:opacity-50"
          >
            <Rocket className="h-4 w-4" />
            {submitting ? "Starting Research..." : "Start Research"}
          </button>
        </div>
      </form>
    </div>
  );
}
