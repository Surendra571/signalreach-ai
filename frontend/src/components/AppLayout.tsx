import { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Users,
  Sparkles,
  History,
  MailCheck,
  BarChart3,
  Settings,
  HelpCircle,
  Menu,
  X,
  Radar,
  Bell,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
} from "lucide-react";
import { Breadcrumbs, Crumb } from "./PageHeader";
import { Avatar } from "./Avatar";
import { StatusBadge } from "./StatusBadge";
import { analyticsService } from "../services/analyticsService";
import { prospectService } from "../services/prospectService";
import { settingsService } from "../services/settingsService";

const PRIMARY_NAV = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/prospects", label: "Prospects", icon: Users },
  { to: "/research/new", label: "New Research", icon: Sparkles },
  { to: "/research-history", label: "Research History", icon: History },
  { to: "/draft-reviews", label: "Draft Reviews", icon: MailCheck },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/settings", label: "Settings", icon: Settings },
];

function getBreadcrumbs(pathname: string): Crumb[] {
  const base: Crumb = { label: "SignalReach AI", to: "/dashboard" };
  if (pathname === "/dashboard" || pathname === "/") {
    return [base, { label: "Overview" }];
  }
  if (pathname.startsWith("/prospects")) return [base, { label: "Prospects" }];
  if (pathname.startsWith("/research/new")) return [base, { label: "New Research" }];
  if (pathname.includes("/live")) {
    return [base, { label: "Research History", to: "/research-history" }, { label: "Live Run" }];
  }
  if (pathname.includes("/results")) {
    return [base, { label: "Research History", to: "/research-history" }, { label: "Results" }];
  }
  if (pathname.startsWith("/research-history")) return [base, { label: "Research History" }];
  if (pathname.startsWith("/draft-reviews")) return [base, { label: "Draft Reviews" }];
  if (pathname.startsWith("/drafts/")) {
    return [base, { label: "Draft Reviews", to: "/draft-reviews" }, { label: "Outreach Review" }];
  }
  if (pathname.startsWith("/analytics")) return [base, { label: "Analytics" }];
  if (pathname.startsWith("/settings")) return [base, { label: "Settings" }];
  return [base];
}

export function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const prefs = settingsService.getPreferences();

  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: analyticsService.getDashboardStats,
    staleTime: 15000,
  });

  const { data: searchResults } = useQuery({
    queryKey: ["global-search", globalSearch],
    queryFn: ({ signal }) => prospectService.list(globalSearch, signal),
    enabled: globalSearch.trim().length >= 2,
  });

  const crumbs = getBreadcrumbs(location.pathname);

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-white border-r border-[#E9EAF2]">
      <div className="flex items-center justify-between px-4 py-4 border-b border-[#E9EAF2]">
        <Link
          to="/dashboard"
          className="flex items-center gap-2.5 min-w-0"
          onClick={() => setMobileOpen(false)}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#6554E8] text-white shadow-sm">
            <Radar className="h-5 w-5" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="truncate">
              <div className="text-sm font-bold text-[#17172A] tracking-tight">SignalReach AI</div>
              <div className="text-[11px] text-[#777B91]">Prospect Intelligence</div>
            </div>
          )}
        </Link>

        {!isMobile && (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-lg p-1.5 text-[#777B91] hover:bg-[#F7F8FC] hover:text-[#17172A]"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
        {PRIMARY_NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setMobileOpen(false)}
            title={collapsed && !isMobile ? label : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-[#F0EEFF] text-[#6554E8]"
                  : "text-[#777B91] hover:bg-[#F7F8FC] hover:text-[#17172A]"
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            {(!collapsed || isMobile) && <span className="truncate">{label}</span>}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-[#E9EAF2] p-3 space-y-1">
        <a
          href="http://127.0.0.1:8000/docs"
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-[#777B91] hover:bg-[#F7F8FC] hover:text-[#17172A]"
        >
          <HelpCircle className="h-4 w-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Help & API Docs</span>}
        </a>

        <Link
          to="/settings"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 hover:bg-[#F7F8FC]"
        >
          <Avatar name={prefs.name} size="sm" />
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-[#17172A]">{prefs.name}</div>
              <div className="truncate text-[11px] text-[#777B91]">Account settings</div>
            </div>
          )}
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F8FC] flex overflow-x-hidden">
      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? "w-[72px]" : "w-64"
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#17172A]/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-50 w-64">{renderSidebarContent(true)}</div>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[#E9EAF2] bg-white/95 backdrop-blur px-4 sm:px-6 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen((p) => !p)}
              className="lg:hidden rounded-lg p-2 text-[#777B91] hover:bg-[#F7F8FC]"
              aria-label="Open navigation"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="hidden sm:block truncate">
              <Breadcrumbs items={crumbs} />
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Global search */}
            <div className="relative hidden md:block w-64">
              <Search className="h-3.5 w-3.5 text-[#777B91] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={globalSearch}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search prospects or companies..."
                className="w-full rounded-xl border border-[#E9EAF2] bg-[#F7F8FC] pl-8 pr-3 py-1.5 text-xs text-[#17172A] placeholder:text-[#777B91] focus:border-[#6554E8] focus:bg-white focus:outline-none"
              />
              {searchFocused && globalSearch.trim().length >= 2 && (
                <div className="absolute left-0 right-0 top-full mt-1.5 rounded-xl border border-[#E9EAF2] bg-white p-1.5 shadow-lg z-40">
                  {!searchResults || searchResults.length === 0 ? (
                    <div className="px-3 py-2 text-xs text-[#777B91]">No matching prospects</div>
                  ) : (
                    searchResults.slice(0, 5).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setGlobalSearch("");
                          if (p.latest_run_id) {
                            navigate(`/research/${p.latest_run_id}/results`);
                          } else {
                            navigate(`/research/new?prospectId=${p.id}`);
                          }
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-[#F7F8FC]"
                      >
                        <div>
                          <div className="font-medium text-[#17172A]">{p.full_name}</div>
                          <div className="text-[11px] text-[#777B91]">
                            {p.job_title} at {p.company_name}
                          </div>
                        </div>
                        {p.latest_run_status && <StatusBadge status={p.latest_run_status} />}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((p) => !p);
                  setProfileOpen(false);
                }}
                className="relative rounded-xl border border-[#E9EAF2] bg-white p-2 text-[#777B91] hover:bg-[#F7F8FC] hover:text-[#17172A]"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {(stats?.pending_reviews || 0) > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#6554E8]" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-[#E9EAF2] bg-white p-3 shadow-xl z-40">
                  <div className="text-xs font-semibold text-[#17172A] pb-2 border-b border-[#E9EAF2]">
                    Recent Research Notifications
                  </div>
                  <div className="mt-2 space-y-2 max-h-60 overflow-y-auto">
                    {!stats?.recent_activity?.length ? (
                      <div className="py-3 text-center text-xs text-[#777B91]">
                        No recent notifications
                      </div>
                    ) : (
                      stats.recent_activity.slice(0, 4).map((act) => (
                        <Link
                          key={act.run_id}
                          to={`/research/${act.run_id}/results`}
                          onClick={() => setNotifOpen(false)}
                          className="block rounded-xl p-2 hover:bg-[#F7F8FC] text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-[#17172A] truncate">
                              {act.company_name}
                            </span>
                            <StatusBadge status={act.status} />
                          </div>
                          <div className="text-[11px] text-[#777B91] mt-0.5">
                            {act.prospect_name}
                          </div>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Primary CTA */}
            <Link
              to="/research/new"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#6554E8] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#5342d6] transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Start Research</span>
            </Link>

            {/* Profile dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((p) => !p);
                  setNotifOpen(false);
                }}
                className="rounded-full focus:outline-none focus:ring-2 focus:ring-[#6554E8]/30"
                aria-label="User menu"
              >
                <Avatar name={prefs.name} size="md" />
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-48 rounded-2xl border border-[#E9EAF2] bg-white p-2 shadow-xl z-40 text-xs">
                  <div className="px-2.5 py-2 border-b border-[#E9EAF2]">
                    <div className="font-semibold text-[#17172A]">{prefs.name}</div>
                    <div className="text-[11px] text-[#777B91] truncate">{prefs.email}</div>
                  </div>
                  <Link
                    to="/settings"
                    onClick={() => setProfileOpen(false)}
                    className="mt-1 block rounded-lg px-2.5 py-2 text-[#17172A] hover:bg-[#F7F8FC]"
                  >
                    Account Settings
                  </Link>
                  <Link
                    to="/draft-reviews"
                    onClick={() => setProfileOpen(false)}
                    className="block rounded-lg px-2.5 py-2 text-[#17172A] hover:bg-[#F7F8FC]"
                  >
                    Draft Review Queue
                  </Link>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
