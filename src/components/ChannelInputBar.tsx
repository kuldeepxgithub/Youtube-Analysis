import React from 'react';
import {
  AlertCircle,
  Download,
  Menu,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AnalysisProgress } from '../types/analytics';

interface ChannelInputBarProps {
  urlInput: string;
  onUrlChange: (value: string) => void;
  onAnalyze: (e?: React.FormEvent) => void;
  onRefresh: () => void;
  onClear: () => void;
  onQuickExportCsv: () => void;
  onOpenManualImport: () => void;
  onOpenMobileMenu: () => void;
  isLoading: boolean;
  progress: AnalysisProgress | null;
  error: string | null;
  errorCode: string | null;
  hasActiveReport: boolean;
  activeChannelName?: string;
}

export const ChannelInputBar: React.FC<ChannelInputBarProps> = ({
  urlInput,
  onUrlChange,
  onAnalyze,
  onRefresh,
  onClear,
  onQuickExportCsv,
  onOpenManualImport,
  onOpenMobileMenu,
  isLoading,
  progress,
  error,
  errorCode,
  hasActiveReport,
  activeChannelName,
}) => {
  return (
    <header className="md:sticky md:top-0 z-30 bg-white/95 dark:bg-[#0E1014]/95 backdrop-blur-sm border-b border-zinc-200 dark:border-zinc-800">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-3.5">
        <form onSubmit={onAnalyze} className="flex flex-col xl:flex-row xl:items-center gap-3">
          {/* Mobile menu button + URL input */}
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative flex-1 min-w-0">
              <label htmlFor="yt-channel-url-input" className="sr-only">
                YouTube channel URL
              </label>
              <Search
                className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="yt-channel-url-input"
                type="text"
                value={urlInput}
                onChange={(e) => onUrlChange(e.target.value)}
                placeholder="Paste YouTube channel URL here…"
                disabled={isLoading}
                autoComplete="off"
                spellCheck={false}
                className="w-full h-10 pl-10 pr-4 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#161920] text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#FF7300]/30 focus:border-[#FF7300] transition-colors disabled:opacity-60"
              />
            </div>
          </div>

          {/* Primary & Utility action buttons */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-[#FF7300] hover:bg-[#E56700] active:bg-[#CC5C00] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7300]"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Analyzing…</span>
                </>
              ) : (
                <span>Analyze Channel</span>
              )}
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading || (!hasActiveReport && !urlInput.trim())}
              title={activeChannelName ? `Refresh data for ${activeChannelName}` : 'Refresh Data'}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#161920] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Data</span>
            </button>

            <button
              type="button"
              onClick={onClear}
              disabled={isLoading || (!hasActiveReport && !urlInput.trim() && !error)}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#161920] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Analysis</span>
            </button>

            <button
              type="button"
              onClick={onQuickExportCsv}
              disabled={!hasActiveReport}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-lg border border-[#4A080B]/25 dark:border-orange-500/30 bg-[#4A080B] hover:bg-[#5E0D11] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={onOpenManualImport}
              disabled={isLoading}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import CSV</span>
            </button>
          </div>
        </form>

        {/* Real processing stage indicator */}
        {isLoading && progress && (
          <div
            role="status"
            aria-live="polite"
            className="mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800/80"
          >
            <div className="flex items-center justify-between text-xs mb-1.5 gap-4">
              <span className="font-medium text-zinc-800 dark:text-zinc-200">
                Stage {progress.stage} of {progress.totalStages}: {progress.label}
              </span>
              <span className="text-zinc-500 dark:text-zinc-400 truncate">
                {progress.detail}
              </span>
            </div>
            <div className="w-full h-1.5 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#FF7300] transition-all duration-300"
                style={{ width: `${Math.round((progress.stage / progress.totalStages) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Validation / Fetch Error Banner with Manual Import Fallback CTA */}
        {error && !isLoading && (
          <div
            role="alert"
            className="mt-3 p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 text-sm text-red-800 dark:text-red-200">
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">{error}</p>
                {(errorCode === 'SOURCE_RESTRICTED' ||
                  errorCode === 'NETWORK_ERROR' ||
                  errorCode === 'NO_PUBLIC_VIDEOS') && (
                  <p className="text-xs text-red-700/80 dark:text-red-300/80 mt-0.5">
                    Automatic public retrieval can occasionally be limited by network or YouTube rate controls. Import a CSV or paste video rows to run the complete local analysis immediately.
                  </p>
                )}
              </div>
            </div>
            {errorCode !== 'INVALID_URL' && (
              <button
                type="button"
                onClick={onOpenManualImport}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#4A080B] hover:bg-[#610D11] text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Open Manual Import</span>
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
