import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { buildChannelReport } from './lib/analyzer';
import {
  buildExportFilename,
  generateCompleteReportCsv,
  triggerCsvDownload,
} from './lib/csvUtils';
import {
  initWorkspaceAuth,
  signInWithGoogleWorkspace,
  signOutGoogleWorkspace,
} from './lib/googleWorkspace';
import {
  clearAllSavedReports,
  deleteReportFromStorage,
  loadComparisonIds,
  loadSavedReports,
  loadThemePreference,
  MAX_COMPARISON_CHANNELS,
  saveComparisonIds,
  saveReportToStorage,
  saveThemePreference,
} from './lib/storage';
import { parseYouTubeChannelUrl } from './lib/urlParser';
import type {
  AnalysisProgress,
  ChannelReport,
  RawChannelData,
  SidebarTab,
} from './types/analytics';
import { CategoriesView } from './components/CategoriesView';
import { ChannelInputBar } from './components/ChannelInputBar';
import { CompareChannelsView } from './components/CompareChannelsView';
import { CsvExportView } from './components/CsvExportView';
import { EmptyWorkspaceState } from './components/EmptyWorkspaceState';
import { ManualImportModal } from './components/ManualImportModal';
import { OpportunitiesView } from './components/OpportunitiesView';
import { OverviewView } from './components/OverviewView';
import { SavedReportsView } from './components/SavedReportsView';
import { Sidebar } from './components/Sidebar';
import { StrategyView } from './components/StrategyView';
import { VideoAnalyticsView } from './components/VideoAnalyticsView';
import { WorkspaceView } from './components/WorkspaceView';

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadThemePreference());
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<SidebarTab>('overview');

  const [urlInput, setUrlInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const [savedReports, setSavedReports] = useState<ChannelReport[]>(() => loadSavedReports());
  const [activeReport, setActiveReport] = useState<ChannelReport | null>(null);
  const [comparisonIds, setComparisonIds] = useState<string[]>(() => loadComparisonIds());

  const [manualImportOpen, setManualImportOpen] = useState(false);

  // Google Workspace Auth state (token kept strictly in memory inside googleWorkspace.ts)
  const [workspaceUser, setWorkspaceUser] = useState<User | null>(null);
  const [workspaceConnected, setWorkspaceConnected] = useState(false);
  const [isWorkspaceSigningIn, setIsWorkspaceSigningIn] = useState(false);

  const activeEventSourceRef = useRef<EventSource | null>(null);

  // Sync light/dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveThemePreference(theme);
  }, [theme]);

  // Initialize Firebase Google Workspace Auth state listener
  useEffect(() => {
    const unsubscribe = initWorkspaceAuth(
      (user) => {
        setWorkspaceUser(user);
        setWorkspaceConnected(true);
      },
      () => {
        setWorkspaceUser(null);
        setWorkspaceConnected(false);
      }
    );
    return () => {
      unsubscribe();
      activeEventSourceRef.current?.close();
    };
  }, []);

  const comparisonReports = useMemo(() => {
    const byId = new Map<string, ChannelReport>();
    for (const r of savedReports) byId.set(r.id, r);
    if (activeReport) byId.set(activeReport.id, activeReport);
    return comparisonIds
      .map((id) => byId.get(id))
      .filter((r): r is ChannelReport => Boolean(r));
  }, [comparisonIds, savedReports, activeReport]);

  const commitRawData = useCallback((rawData: RawChannelData) => {
    setProgress({
      stage: 5,
      totalStages: 5,
      label: 'Running local analytics engine',
      detail: 'Computing KPIs, categories, strategy insights, and keyword heatmap…',
    });

    const report = buildChannelReport(rawData);
    setActiveReport(report);
    setUrlInput(report.channel.url);
    const updatedSaved = saveReportToStorage(report);
    setSavedReports(updatedSaved);
    setError(null);
    setErrorCode(null);
    setIsLoading(false);
    setProgress(null);

    setActiveTab((prev) =>
      prev === 'saved' || prev === 'export' || prev === 'workspace' ? 'overview' : prev
    );
  }, []);

  const runLiveAnalysis = useCallback(
    async (targetUrl: string) => {
      const parsed = parseYouTubeChannelUrl(targetUrl);
      if (!parsed.valid) {
        setError(parsed.error || 'Please enter a valid YouTube channel URL.');
        setErrorCode('INVALID_URL');
        return;
      }

      activeEventSourceRef.current?.close();
      setIsLoading(true);
      setError(null);
      setErrorCode(null);
      setProgress({
        stage: 1,
        totalStages: 5,
        label: 'Validating URL',
        detail: `Connecting to ${parsed.identifier}…`,
      });

      const streamUrl = `/api/youtube/analyze-stream?url=${encodeURIComponent(targetUrl.trim())}`;

      // Try Server-Sent Events for real stage-by-stage progress
      if (typeof EventSource !== 'undefined') {
        const es = new EventSource(streamUrl);
        activeEventSourceRef.current = es;
        let settled = false;

        es.addEventListener('progress', (ev) => {
          try {
            const payload = JSON.parse((ev as MessageEvent).data) as AnalysisProgress;
            setProgress(payload);
          } catch {
            // ignore malformed progress frame
          }
        });

        es.addEventListener('complete', (ev) => {
          settled = true;
          es.close();
          activeEventSourceRef.current = null;
          try {
            const payload = JSON.parse((ev as MessageEvent).data) as {
              ok: boolean;
              data?: RawChannelData;
              error?: string;
              code?: string;
            };
            if (payload.ok && payload.data) {
              commitRawData(payload.data);
            } else {
              setIsLoading(false);
              setProgress(null);
              setError(payload.error || 'Could not retrieve public channel data.');
              setErrorCode(payload.code || 'SOURCE_RESTRICTED');
            }
          } catch {
            setIsLoading(false);
            setProgress(null);
            setError('Received unreadable response from server.');
            setErrorCode('NETWORK_ERROR');
          }
        });

        es.addEventListener('error_result', (ev) => {
          settled = true;
          es.close();
          activeEventSourceRef.current = null;
          try {
            const payload = JSON.parse((ev as MessageEvent).data) as {
              error?: string;
              code?: string;
            };
            setError(payload.error || 'Could not retrieve channel data.');
            setErrorCode(payload.code || 'SOURCE_RESTRICTED');
          } catch {
            setError('Could not retrieve public channel data.');
            setErrorCode('SOURCE_RESTRICTED');
          }
          setIsLoading(false);
          setProgress(null);
        });

        es.onerror = () => {
          if (settled) return;
          es.close();
          activeEventSourceRef.current = null;
          // Fallback to standard POST request
          void fallbackPostAnalyze(targetUrl);
        };
        return;
      }

      await fallbackPostAnalyze(targetUrl);
    },
    [commitRawData]
  );

  const fallbackPostAnalyze = async (targetUrl: string) => {
    try {
      const res = await fetch('/api/youtube/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetUrl.trim() }),
      });
      const body = (await res.json()) as {
        ok?: boolean;
        data?: RawChannelData;
        error?: string;
        code?: string;
      };
      if (res.ok && body.ok && body.data) {
        commitRawData(body.data);
      } else {
        setError(body.error || 'Could not retrieve channel data from YouTube.');
        setErrorCode(body.code || 'SOURCE_RESTRICTED');
        setIsLoading(false);
        setProgress(null);
      }
    } catch {
      setError(
        'Network failure while reaching the analysis endpoint. Use Manual CSV Import to analyze local channel data.'
      );
      setErrorCode('NETWORK_ERROR');
      setIsLoading(false);
      setProgress(null);
    }
  };

  const handleAnalyzeSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    void runLiveAnalysis(urlInput);
  };

  const handleRefresh = () => {
    const target = activeReport?.channel.url || urlInput;
    if (!target.trim()) return;
    void runLiveAnalysis(target);
  };

  const handleClearAnalysis = () => {
    activeEventSourceRef.current?.close();
    activeEventSourceRef.current = null;
    setIsLoading(false);
    setProgress(null);
    setActiveReport(null);
    setUrlInput('');
    setError(null);
    setErrorCode(null);
    setActiveTab('overview');
  };

  const handleQuickExportCsv = () => {
    if (!activeReport) return;
    const csv = generateCompleteReportCsv(activeReport);
    triggerCsvDownload(csv, buildExportFilename(activeReport.channel.name));
  };

  const handleToggleComparison = (reportId: string) => {
    setComparisonIds((prev) => {
      const exists = prev.includes(reportId);
      const next = exists
        ? prev.filter((id) => id !== reportId)
        : prev.length < MAX_COMPARISON_CHANNELS
          ? [...prev, reportId]
          : prev;
      return saveComparisonIds(next);
    });
  };

  const handleLoadSavedReport = (report: ChannelReport) => {
    setActiveReport(report);
    setUrlInput(report.channel.url);
    setError(null);
    setErrorCode(null);
    setActiveTab('overview');
  };

  const handleDeleteSavedReport = (reportId: string) => {
    const updated = deleteReportFromStorage(reportId);
    setSavedReports(updated);
    setComparisonIds((prev) => saveComparisonIds(prev.filter((id) => id !== reportId)));
    if (activeReport?.id === reportId) {
      setActiveReport(null);
    }
  };

  const handleClearAllSaved = () => {
    clearAllSavedReports();
    setSavedReports([]);
    setComparisonIds([]);
  };

  const handleWorkspaceSignIn = async () => {
    setIsWorkspaceSigningIn(true);
    try {
      const { user } = await signInWithGoogleWorkspace();
      setWorkspaceUser(user);
      setWorkspaceConnected(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Google Workspace sign-in was cancelled or failed.'
      );
      setErrorCode('AUTH_ERROR');
    } finally {
      setIsWorkspaceSigningIn(false);
    }
  };

  const handleWorkspaceSignOut = async () => {
    await signOutGoogleWorkspace();
    setWorkspaceUser(null);
    setWorkspaceConnected(false);
  };

  const renderMainContent = () => {
    if (activeTab === 'compare') {
      return (
        <CompareChannelsView
          comparisonReports={comparisonReports}
          savedReports={savedReports}
          onAddToComparison={handleToggleComparison}
          onRemoveFromComparison={handleToggleComparison}
          onLoadReport={handleLoadSavedReport}
          onOpenManualImport={() => setManualImportOpen(true)}
          theme={theme}
        />
      );
    }

    if (activeTab === 'saved') {
      return (
        <SavedReportsView
          savedReports={savedReports}
          activeReportId={activeReport?.id}
          comparisonIds={comparisonIds}
          onLoadReport={handleLoadSavedReport}
          onToggleComparison={handleToggleComparison}
          onDeleteReport={handleDeleteSavedReport}
          onClearAllSaved={handleClearAllSaved}
        />
      );
    }

    if (activeTab === 'export') {
      return (
        <CsvExportView
          report={activeReport}
          comparisonReports={comparisonReports}
        />
      );
    }

    if (activeTab === 'workspace') {
      return (
        <WorkspaceView
          report={activeReport}
          comparisonReports={comparisonReports}
          user={workspaceUser}
          isConnected={workspaceConnected}
          isSigningIn={isWorkspaceSigningIn}
          onSignIn={handleWorkspaceSignIn}
          onSignOut={handleWorkspaceSignOut}
        />
      );
    }

    // Channel-dependent tabs
    if (!activeReport) {
      return (
        <EmptyWorkspaceState
          onOpenManualImport={() => setManualImportOpen(true)}
          onOpenSavedReports={() => setActiveTab('saved')}
          savedCount={savedReports.length}
        />
      );
    }

    switch (activeTab) {
      case 'overview':
        return (
          <OverviewView
            report={activeReport}
            isInComparison={comparisonIds.includes(activeReport.id)}
            canAddComparison={comparisonIds.length < MAX_COMPARISON_CHANNELS}
            onToggleComparison={() => handleToggleComparison(activeReport.id)}
          />
        );
      case 'videos':
        return <VideoAnalyticsView report={activeReport} theme={theme} />;
      case 'categories':
        return <CategoriesView report={activeReport} />;
      case 'strategy':
        return <StrategyView report={activeReport} />;
      case 'opportunities':
        return <OpportunitiesView report={activeReport} />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen flex overflow-x-clip bg-white dark:bg-[#0E1014] text-zinc-900 dark:text-zinc-100">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        savedCount={savedReports.length}
        compareCount={comparisonReports.length}
        workspaceConnected={workspaceConnected}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <ChannelInputBar
          urlInput={urlInput}
          onUrlChange={(val) => {
            setUrlInput(val);
            if (errorCode === 'INVALID_URL') {
              setError(null);
              setErrorCode(null);
            }
          }}
          onAnalyze={handleAnalyzeSubmit}
          onRefresh={handleRefresh}
          onClear={handleClearAnalysis}
          onQuickExportCsv={handleQuickExportCsv}
          onOpenManualImport={() => setManualImportOpen(true)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          isLoading={isLoading}
          progress={progress}
          error={error}
          errorCode={errorCode}
          hasActiveReport={Boolean(activeReport)}
          activeChannelName={activeReport?.channel.name}
        />

        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {renderMainContent()}
        </main>
      </div>

      <ManualImportModal
        open={manualImportOpen}
        onClose={() => setManualImportOpen(false)}
        onImportComplete={commitRawData}
        initialChannelUrl={urlInput}
      />
    </div>
  );
}
