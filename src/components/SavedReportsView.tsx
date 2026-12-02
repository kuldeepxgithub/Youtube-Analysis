import React from 'react';
import { Check, FolderOpen, Plus, Trash2 } from 'lucide-react';
import type { ChannelReport } from '../types/analytics';
import { formatCompactNumber, formatPercent } from '../lib/metrics';
import { MAX_COMPARISON_CHANNELS } from '../lib/storage';

interface SavedReportsViewProps {
  savedReports: ChannelReport[];
  activeReportId?: string;
  comparisonIds: string[];
  onLoadReport: (report: ChannelReport) => void;
  onToggleComparison: (reportId: string) => void;
  onDeleteReport: (reportId: string) => void;
  onClearAllSaved: () => void;
}

export const SavedReportsView: React.FC<SavedReportsViewProps> = ({
  savedReports,
  activeReportId,
  comparisonIds,
  onLoadReport,
  onToggleComparison,
  onDeleteReport,
  onClearAllSaved,
}) => {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl text-zinc-900 dark:text-zinc-100">
            Saved Reports ({savedReports.length})
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Stored locally in your browser (localStorage) so you can revisit analyses without fetching again.
          </p>
        </div>

        {savedReports.length > 0 && (
          <button
            type="button"
            onClick={onClearAllSaved}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Local History</span>
          </button>
        )}
      </div>

      {savedReports.length === 0 ? (
        <div className="p-10 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] text-center space-y-2">
          <p className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
            No Saved Reports Yet
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Completed analyses are automatically saved to localStorage for quick offline review and competitor comparisons.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {savedReports.map((r) => {
            const isActive = r.id === activeReportId;
            const inCompare = comparisonIds.includes(r.id);
            const canCompare = inCompare || comparisonIds.length < MAX_COMPARISON_CHANNELS;

            return (
              <article
                key={r.id}
                className={`p-5 rounded-xl border bg-white dark:bg-[#13161C] flex flex-col justify-between gap-4 ${
                  isActive
                    ? 'border-[#FF7300]'
                    : 'border-zinc-200 dark:border-zinc-800'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100 truncate">
                      {r.channel.name}
                    </h2>
                    {isActive && (
                      <span className="text-[11px] font-medium text-[#FF7300] shrink-0">
                        Active
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    <span>{r.niche.primaryNiche}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{r.kpis.totalVideosAnalyzed} videos</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{new Date(r.analyzedAt).toLocaleDateString()}</span>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-xs">
                    <div>
                      <div className="text-zinc-400 dark:text-zinc-500">Avg Views</div>
                      <div className="font-mono font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums mt-0.5">
                        {formatCompactNumber(r.kpis.averageViews)}
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-400 dark:text-zinc-500">Median</div>
                      <div className="font-mono font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums mt-0.5">
                        {formatCompactNumber(r.kpis.medianViews)}
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-400 dark:text-zinc-500">Engagement</div>
                      <div className="font-mono font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums mt-0.5">
                        {formatPercent(r.kpis.averageEngagementRate)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onLoadReport(r)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF7300] hover:bg-[#E56700] text-white text-xs font-medium cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>Open</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleComparison(r.id)}
                      disabled={!canCompare}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                        inCompare
                          ? 'border-[#FF7300] text-[#4A080B] dark:text-orange-300 bg-[#FF7300]/10'
                          : 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-40'
                      }`}
                    >
                      {inCompare ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                      <span>{inCompare ? 'Comparing' : 'Compare'}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteReport(r.id)}
                    aria-label={`Delete saved report for ${r.channel.name}`}
                    className="p-1.5 rounded-md text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
