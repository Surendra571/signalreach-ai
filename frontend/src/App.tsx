import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./components/AppLayout";
import { ToastProvider } from "./components/ToastNotification";
import { OverviewPage } from "./pages/OverviewPage";
import { ProspectsPage } from "./pages/ProspectsPage";
import { NewResearchPage } from "./pages/NewResearchPage";
import { LiveResearchRunPage } from "./pages/LiveResearchRunPage";
import { ResearchResultsPage } from "./pages/ResearchResultsPage";
import { ResearchHistoryPage } from "./pages/ResearchHistoryPage";
import { DraftReviewsPage } from "./pages/DraftReviewsPage";
import { OutreachReviewPage } from "./pages/OutreachReviewPage";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { SettingsPage } from "./pages/SettingsPage";

export function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<OverviewPage />} />
            <Route path="/prospects" element={<ProspectsPage />} />
            <Route path="/research/new" element={<NewResearchPage />} />
            <Route path="/new-research" element={<Navigate to="/research/new" replace />} />
            <Route path="/research/:runId/live" element={<LiveResearchRunPage />} />
            <Route path="/research/:runId" element={<LiveResearchRunPage />} />
            <Route path="/research/:runId/results" element={<ResearchResultsPage />} />
            <Route path="/draft-reviews" element={<DraftReviewsPage />} />
            <Route path="/drafts" element={<Navigate to="/draft-reviews" replace />} />
            <Route path="/drafts/:draftId" element={<OutreachReviewPage />} />
            <Route path="/research-history" element={<ResearchHistoryPage />} />
            <Route path="/history" element={<Navigate to="/research-history" replace />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}

export default App;
