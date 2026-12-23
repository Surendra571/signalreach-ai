import { FormEvent, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import {
  Plus,
  Upload,
  Download,
  Trash2,
  Play,
  Eye,
  FolderPlus,
  Filter,
  X,
} from "lucide-react";
import { Prospect } from "../api/client";
import { prospectService } from "../services/prospectService";
import { PageHeader } from "../components/PageHeader";
import { SearchInput, Pagination } from "../components/SearchAndPagination";
import { StatusBadge } from "../components/StatusBadge";
import { ScoreIndicator } from "../components/ScoreIndicator";
import { Avatar } from "../components/Avatar";
import { EmptyState, ErrorState, LoadingState } from "../components/States";
import { useToast } from "../components/ToastNotification";

type SegmentKey =
  | "all"
  | "recent"
  | "completed"
  | "pending"
  | "strong"
  | "needs_review"
  | string;

const PAGE_SIZE = 10;

export function ProspectsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [segment, setSegment] = useState<SegmentKey>("all");
  const [customLists, setCustomLists] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("sr_custom_lists") || '["Enterprise Q1"]');
    } catch {
      return ["Enterprise Q1"];
    }
  });
  const [newListName, setNewListName] = useState("");
  const [addingList, setAddingList] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [signalFilter, setSignalFilter] = useState("all");
  const [jobTitleFilter, setJobTitleFilter] = useState("");
  const [companyFilter, setCompanyFilter] = useState("");
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [sortBy, setSortBy] = useState<"newest" | "name" | "score">("newest");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modals
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvError, setCsvError] = useState<string | null>(null);

  // Add Prospect Form state
  const [fullName, setFullName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");

  const { data: prospects, isLoading, error, refetch } = useQuery({
    queryKey: ["prospects", search],
    queryFn: ({ signal }) => prospectService.list(search, signal),
  });

  const createMutation = useMutation({
    mutationFn: prospectService.create,
    onSuccess: () => {
      showToast("Prospect saved.", "success");
      queryClient.invalidateQueries({ queryKey: ["prospects"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      setAddModalOpen(false);
      setFullName("");
      setCompanyName("");
      setJobTitle("");
      setCompanyWebsite("");
      setLinkedinUrl("");
    },
    onError: (err) => showToast((err as Error).message, "error"),
  });

  const deleteMutation = useMutation({
    mutationFn: prospectService.remove,
    onSuccess: () => {
      showToast("Prospect deleted.", "info");
      queryClient.invalidateQueries({ queryKey: ["prospects"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
    },
    onError: (err) => showToast((err as Error).message, "error"),
  });

  async function handleBulkDelete() {
    for (const id of selectedIds) {
      await prospectService.remove(id);
    }
    setSelectedIds([]);
    queryClient.invalidateQueries({ queryKey: ["prospects"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
    showToast(`Deleted ${selectedIds.length} prospect(s).`, "info");
  }

  function handleExportCsv() {
    const rows = filteredProspects;
    const header = ["Full Name", "Company", "Job Title", "Website", "Status", "Signal Score"];
    const lines = [
      header.join(","),
      ...rows.map((p) =>
        [
          `"${p.full_name.replace(/"/g, '""')}"`,
          `"${p.company_name.replace(/"/g, '""')}"`,
          `"${p.job_title.replace(/"/g, '""')}"`,
          `"${p.company_website}"`,
          `"${p.latest_run_status || "not_researched"}"`,
          `"${p.top_signal_score ?? ""}"`,
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "signalreach-prospects.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCsvUpload(file: File | undefined) {
    if (!file) return;
    setCsvError(null);
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) {
      setCsvError("CSV must contain a header row and at least one prospect row.");
      return;
    }
    const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
    const required = ["full_name", "company_name", "job_title", "company_website"];
    const missing = required.filter((col) => !headers.includes(col));
    if (missing.length > 0) {
      setCsvError(`Missing required CSV columns: ${missing.join(", ")}`);
      return;
    }

    let imported = 0;
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
      const record: Record<string, string> = {};
      headers.forEach((h, idx) => {
        record[h] = cols[idx] || "";
      });
      if (!record.full_name || !record.company_name || !record.job_title || !record.company_website) {
        continue;
      }
      await prospectService.create({
        full_name: record.full_name,
        company_name: record.company_name,
        job_title: record.job_title,
        company_website: record.company_website,
        linkedin_url: record.linkedin_url || null,
      });
      imported++;
    }

    queryClient.invalidateQueries({ queryKey: ["prospects"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
    setCsvModalOpen(false);
    showToast(`Imported ${imported} prospect(s) from CSV.`, "success");
  }

  function handleAddList(e: FormEvent) {
    e.preventDefault();
    const trimmed = newListName.trim();
    if (!trimmed) return;
    const updated = [...new Set([...customLists, trimmed])];
    setCustomLists(updated);
    localStorage.setItem("sr_custom_lists", JSON.stringify(updated));
    setNewListName("");
    setAddingList(false);
  }

  const filteredProspects = useMemo(() => {
    let list = [...(prospects || [])];

    if (segment === "recent") {
      list = list.slice(0, 10);
    } else if (segment === "completed") {
      list = list.filter((p) => p.latest_run_status === "completed");
    } else if (segment === "pending") {
      list = list.filter(
        (p) => !p.latest_run_status || p.latest_run_status === "pending" || p.latest_run_status === "running"
      );
    } else if (segment === "strong") {
      list = list.filter((p) => (p.top_signal_score ?? 0) >= 70);
    } else if (segment === "needs_review") {
      list = list.filter(
        (p) => p.latest_run_status === "needs_review" || p.latest_run_status === "insufficient_evidence"
      );
    }

    if (statusFilter !== "all") {
      if (statusFilter === "not_researched") {
        list = list.filter((p) => !p.latest_run_status);
      } else {
        list = list.filter((p) => p.latest_run_status === statusFilter);
      }
    }

    if (signalFilter === "strong") list = list.filter((p) => (p.top_signal_score ?? 0) >= 70);
    if (signalFilter === "moderate")
      list = list.filter((p) => (p.top_signal_score ?? 0) >= 45 && (p.top_signal_score ?? 0) < 70);
    if (signalFilter === "weak")
      list = list.filter((p) => p.top_signal_score !== null && (p.top_signal_score ?? 0) < 45);

    if (jobTitleFilter.trim()) {
      const q = jobTitleFilter.toLowerCase();
      list = list.filter((p) => p.job_title.toLowerCase().includes(q));
    }
    if (companyFilter.trim()) {
      const q = companyFilter.toLowerCase();
      list = list.filter((p) => p.company_name.toLowerCase().includes(q));
    }

    if (sortBy === "name") {
      list.sort((a, b) => a.full_name.localeCompare(b.full_name));
    } else if (sortBy === "score") {
      list.sort((a, b) => (b.top_signal_score ?? -1) - (a.top_signal_score ?? -1));
    }

    return list;
  }, [prospects, segment, statusFilter, signalFilter, jobTitleFilter, companyFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredProspects.length / PAGE_SIZE));
  const pagedProspects = filteredProspects.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleSelectAll() {
    const pageIds = pagedProspects.map((p) => p.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => [...new Set([...prev, ...pageIds])]);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Prospects (${filteredProspects.length})`}
        subtitle="Manage your B2B prospect segments, CSV imports, and research status."
        actions={
          <>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9EAF2] bg-white px-3.5 py-2 text-xs font-medium text-[#17172A] hover:bg-[#F7F8FC]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => setCsvModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9EAF2] bg-white px-3.5 py-2 text-xs font-medium text-[#17172A] hover:bg-[#F7F8FC]"
            >
              <Upload className="h-3.5 w-3.5" />
              Import CSV
            </button>
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#6554E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5342d6]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Prospect
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left panel: Lists & Saved Segments (Reference Image 2) */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="rounded-2xl border border-[#E9EAF2] bg-white p-4 shadow-sm space-y-1">
            <div className="px-2 pb-2 text-xs font-semibold uppercase tracking-wider text-[#777B91]">
              Segments
            </div>
            {[
              { key: "all", label: "All Prospects" },
              { key: "recent", label: "Recently Added" },
              { key: "completed", label: "Research Completed" },
              { key: "pending", label: "Research Pending" },
              { key: "strong", label: "Strong Signals (70+)" },
              { key: "needs_review", label: "Needs Review" },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setSegment(item.key);
                  setPage(1);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                  segment === item.key
                    ? "bg-[#F0EEFF] text-[#6554E8]"
                    : "text-[#777B91] hover:bg-[#F7F8FC] hover:text-[#17172A]"
                }`}
              >
                <span>{item.label}</span>
              </button>
            ))}

            <div className="pt-3 mt-3 border-t border-[#E9EAF2]">
              <div className="flex items-center justify-between px-2 pb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#777B91]">
                  Custom Lists
                </span>
                <button
                  type="button"
                  onClick={() => setAddingList((p) => !p)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#6554E8] hover:underline"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  Add List
                </button>
              </div>

              {addingList && (
                <form onSubmit={handleAddList} className="mb-2 flex gap-1.5">
                  <input
                    type="text"
                    value={newListName}
                    onChange={(e) => setNewListName(e.target.value)}
                    placeholder="List name..."
                    className="flex-1 rounded-lg border border-[#E9EAF2] px-2.5 py-1 text-xs focus:border-[#6554E8] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#6554E8] px-2.5 py-1 text-xs font-medium text-white"
                  >
                    Save
                  </button>
                </form>
              )}

              {customLists.map((listName) => (
                <button
                  key={listName}
                  type="button"
                  onClick={() => setSegment(`custom:${listName}`)}
                  className={`flex w-full items-center rounded-xl px-3 py-2 text-xs font-medium ${
                    segment === `custom:${listName}`
                      ? "bg-[#F0EEFF] text-[#6554E8]"
                      : "text-[#777B91] hover:bg-[#F7F8FC]"
                  }`}
                >
                  {listName}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="lg:col-span-9 space-y-4">
          {/* Search & Filter Chips */}
          <div className="rounded-2xl border border-[#E9EAF2] bg-white p-4 shadow-sm space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <SearchInput
                value={search}
                onChange={(v) => {
                  setSearch(v);
                  setPage(1);
                }}
                placeholder="Search prospects by name, company, or job title..."
                className="flex-1"
              />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as "newest" | "name" | "score")}
                className="rounded-xl border border-[#E9EAF2] bg-white px-3 py-2 text-xs font-medium text-[#17172A] focus:border-[#6554E8] focus:outline-none"
              >
                <option value="newest">Sort: Newest</option>
                <option value="name">Sort: Name (A–Z)</option>
                <option value="score">Sort: Highest Score</option>
              </select>
              <button
                type="button"
                onClick={() => setShowMoreFilters((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9EAF2] bg-[#F7F8FC] px-3 py-2 text-xs font-medium text-[#17172A] hover:bg-[#F0EEFF]"
              >
                <Filter className="h-3.5 w-3.5 text-[#6554E8]" />
                More Filters
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-full border border-[#E9EAF2] bg-[#F7F8FC] px-3 py-1.5 font-medium text-[#17172A]"
              >
                <option value="all">Research Status: All</option>
                <option value="completed">Completed</option>
                <option value="needs_review">Needs Review</option>
                <option value="insufficient_evidence">Insufficient Evidence</option>
                <option value="failed">Failed</option>
                <option value="not_researched">Not Researched</option>
              </select>

              <select
                value={signalFilter}
                onChange={(e) => setSignalFilter(e.target.value)}
                className="rounded-full border border-[#E9EAF2] bg-[#F7F8FC] px-3 py-1.5 font-medium text-[#17172A]"
              >
                <option value="all">Signal Strength: All</option>
                <option value="strong">Strong (70+)</option>
                <option value="moderate">Moderate (45–69)</option>
                <option value="weak">Weak (&lt;45)</option>
              </select>

              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleBulkDelete}
                  className="ml-auto inline-flex items-center gap-1 rounded-full bg-[#DF5B66]/10 px-3 py-1.5 font-medium text-[#DF5B66] hover:bg-[#DF5B66]/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Selected ({selectedIds.length})
                </button>
              )}
            </div>

            {showMoreFilters && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E9EAF2]">
                <input
                  type="text"
                  value={jobTitleFilter}
                  onChange={(e) => setJobTitleFilter(e.target.value)}
                  placeholder="Filter by Job Title..."
                  className="rounded-xl border border-[#E9EAF2] px-3 py-1.5 text-xs focus:border-[#6554E8] focus:outline-none"
                />
                <input
                  type="text"
                  value={companyFilter}
                  onChange={(e) => setCompanyFilter(e.target.value)}
                  placeholder="Filter by Company..."
                  className="rounded-xl border border-[#E9EAF2] px-3 py-1.5 text-xs focus:border-[#6554E8] focus:outline-none"
                />
              </div>
            )}
          </div>

          {isLoading && <LoadingState message="Loading prospects..." />}
          {error && <ErrorState message={(error as Error).message} onRetry={() => refetch()} />}

          {!isLoading && !error && pagedProspects.length === 0 && (
            <EmptyState
              title="No prospects match your filters"
              description="Add a new prospect or clear your active segment filters."
              action={
                <button
                  type="button"
                  onClick={() => setAddModalOpen(true)}
                  className="rounded-xl bg-[#6554E8] px-4 py-2 text-xs font-semibold text-white"
                >
                  Add Prospect
                </button>
              }
            />
          )}

          {!isLoading && !error && pagedProspects.length > 0 && (
            <div className="rounded-2xl border border-[#E9EAF2] bg-white shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-[#E9EAF2] text-xs">
                  <thead className="bg-[#F7F8FC] text-left font-semibold uppercase tracking-wider text-[#777B91]">
                    <tr>
                      <th className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={
                            pagedProspects.length > 0 &&
                            pagedProspects.every((p) => selectedIds.includes(p.id))
                          }
                          onChange={toggleSelectAll}
                          aria-label="Select all prospects on page"
                        />
                      </th>
                      <th className="px-4 py-3">Prospect</th>
                      <th className="px-4 py-3">Job Title</th>
                      <th className="px-4 py-3">Company</th>
                      <th className="px-4 py-3">Research Status</th>
                      <th className="px-4 py-3">Signal Score</th>
                      <th className="px-4 py-3">Last Research</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E9EAF2]">
                    {pagedProspects.map((p: Prospect) => (
                      <tr key={p.id} className="hover:bg-[#F7F8FC] transition-colors">
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(p.id)}
                            onChange={() => toggleSelect(p.id)}
                            aria-label={`Select ${p.full_name}`}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={p.full_name} size="sm" />
                            <div>
                              <div className="font-semibold text-[#17172A]">
                                {p.full_name}
                                {p.is_demo && (
                                  <span className="ml-1.5 rounded bg-[#F0EEFF] px-1.5 py-0.5 text-[10px] font-semibold text-[#6554E8]">
                                    DEMO
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#777B91]">{p.company_website}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[#777B91]">{p.job_title}</td>
                        <td className="px-4 py-3 font-medium text-[#17172A]">{p.company_name}</td>
                        <td className="px-4 py-3">
                          {p.latest_run_status ? (
                            <StatusBadge status={p.latest_run_status} />
                          ) : (
                            <span className="text-[#777B91]">Not run</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <ScoreIndicator score={p.top_signal_score} showLabel={false} />
                        </td>
                        <td className="px-4 py-3 text-[#777B91] whitespace-nowrap">
                          {p.last_research_date
                            ? new Date(p.last_research_date).toLocaleDateString()
                            : "—"}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                          {p.latest_run_id && (
                            <Link
                              to={`/research/${p.latest_run_id}/results`}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E9EAF2] bg-white px-2.5 py-1 font-medium text-[#17172A] hover:bg-[#F7F8FC]"
                            >
                              <Eye className="h-3 w-3" />
                              Details
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => navigate(`/research/new?prospectId=${p.id}`)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#F0EEFF] px-2.5 py-1 font-medium text-[#6554E8] hover:bg-[#6554E8] hover:text-white transition-colors"
                          >
                            <Play className="h-3 w-3" />
                            Research
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMutation.mutate(p.id)}
                            className="inline-flex items-center rounded-lg p-1 text-[#DF5B66] hover:bg-[#DF5B66]/10"
                            aria-label={`Delete ${p.full_name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
            </div>
          )}
        </div>
      </div>

      {/* Add Prospect Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17172A]/40 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#E9EAF2] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-[#17172A]">Add New Prospect</h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="rounded-lg p-1 text-[#777B91] hover:bg-[#F7F8FC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate({
                  full_name: fullName.trim(),
                  company_name: companyName.trim(),
                  job_title: jobTitle.trim(),
                  company_website: companyWebsite.trim(),
                  linkedin_url: linkedinUrl.trim() || null,
                });
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#17172A] mb-1">Full Name *</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Sarah Chen"
                    className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2 focus:border-[#6554E8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#17172A] mb-1">Company Name *</label>
                  <input
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Ramp"
                    className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2 focus:border-[#6554E8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#17172A] mb-1">Job Title *</label>
                  <input
                    required
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="VP Operations"
                    className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2 focus:border-[#6554E8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#17172A] mb-1">Company Website *</label>
                  <input
                    required
                    value={companyWebsite}
                    onChange={(e) => setCompanyWebsite(e.target.value)}
                    placeholder="https://ramp.com"
                    className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2 focus:border-[#6554E8] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-[#17172A] mb-1">
                  LinkedIn URL (Optional)
                </label>
                <input
                  value={linkedinUrl}
                  onChange={(e) => setLinkedinUrl(e.target.value)}
                  placeholder="https://www.linkedin.com/in/..."
                  className="w-full rounded-xl border border-[#E9EAF2] px-3 py-2 focus:border-[#6554E8] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="rounded-xl border border-[#E9EAF2] px-4 py-2 font-medium text-[#17172A]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="rounded-xl bg-[#6554E8] px-4 py-2 font-semibold text-white"
                >
                  {createMutation.isPending ? "Saving..." : "Save Prospect"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import CSV Modal */}
      {csvModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17172A]/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E9EAF2] bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#17172A]">Import Prospects CSV</h3>
              <button
                type="button"
                onClick={() => setCsvModalOpen(false)}
                className="rounded-lg p-1 text-[#777B91] hover:bg-[#F7F8FC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[#777B91]">
              Required columns: <code>full_name, company_name, job_title, company_website</code>{" "}
              (optional: <code>linkedin_url</code>).
            </p>
            <input
              type="file"
              accept=".csv"
              onChange={(e) => handleCsvUpload(e.target.files?.[0])}
              className="block w-full text-xs text-[#777B91]"
            />
            {csvError && <div className="text-xs text-[#DF5B66]">{csvError}</div>}
          </div>
        </div>
      )}
    </div>
  );
}
