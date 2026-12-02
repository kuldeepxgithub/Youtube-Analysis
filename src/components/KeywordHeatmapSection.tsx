import React, { useMemo, useState } from 'react';
import { ExternalLink, Flame, TrendingDown, TrendingUp } from 'lucide-react';
import type { KeywordHeatmapItem, KeywordHeatmapSummary } from '../types/analytics';
import { formatCompactNumber, formatPercent } from '../lib/metrics';
import { isSafeHttpUrl } from '../lib/urlParser';

interface KeywordHeatmapSectionProps {
  heatmap: KeywordHeatmapSummary;
}

type TermScope = 'all' | 'phrases' | 'single';
type SortMode = 'weighted' | 'performance' | 'frequency';

function getTileClasses(item: KeywordHeatmapItem, isSelected: boolean): string {
  const ring = isSelected ? 'ring-2 ring-[#FF7300] ring-offset-2 dark:ring-offset-[#13161C]' : '';
  switch (item.heatTier) {
    case 'Breakout':
      return `bg-[#4A080B] text-white border-[#4A080B] hover:bg-[#5E0D11] ${ring}`;
    case 'High':
      return `bg-[#FF7300]/15 dark:bg-[#FF7300]/22 text-[#4A080B] dark:text-orange-100 border-[#FF7300]/45 hover:bg-[#FF7300]/25 ${ring}`;
    case 'Neutral':
      return `bg-zinc-100 dark:bg-zinc-800/80 text-zinc-900 dark:text-zinc-100 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 ${ring}`;
    case 'Low':
      return `bg-zinc-50 dark:bg-[#161920] text-zinc-600 dark:text-zinc-400 border-zinc-200/80 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 ${ring}`;
    default:
      return `bg-zinc-50 dark:bg-[#161920] text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 ${ring}`;
  }
}

export const KeywordHeatmapSection: React.FC<KeywordHeatmapSectionProps> = ({ heatmap }) => {
  const [scope, setScope] = useState<TermScope>('all');
  const [sortMode, setSortMode] = useState<SortMode>('weighted');
  const [selectedTermKey, setSelectedTermKey] = useState<string | null>(
    heatmap.allTerms[0]?.term || null
  );

  const visibleItems = useMemo(() => {
    const source =
      scope === 'phrases'
        ? heatmap.phrases
        : scope === 'single'
          ? heatmap.singleTerms
          : heatmap.allTerms;

    const copy = [...source];
    copy.sort((a, b) => {
      if (sortMode === 'performance') {
        return (b.averagePerformanceScore ?? -1) - (a.averagePerformanceScore ?? -1);
      }
      if (sortMode === 'frequency') {
        return b.frequency - a.frequency || (b.averagePerformanceScore ?? -1) - (a.averagePerformanceScore ?? -1);
      }
      return (b.weightedImpactScore ?? -1) - (a.weightedImpactScore ?? -1);
    });
    return copy;
  }, [heatmap, scope, sortMode]);

  const selectedItem = useMemo(
    () =>
      visibleItems.find((i) => i.term === selectedTermKey) ||
      visibleItems[0] ||
      null,
    [visibleItems, selectedTermKey]
  );

  if (heatmap.allTerms.length === 0) {
    return (
      <section className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
        <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
          Title Keyword & Phrase Performance Heatmap
        </h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-2">
          Not enough video titles with performance scores to build the keyword correlation heatmap.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="keyword-heatmap-heading"
      className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] space-y-6"
    >
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-[#FF7300] shrink-0" />
            <h2
              id="keyword-heatmap-heading"
              className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100"
            >
              Title Keyword & Phrase Performance Heatmap
            </h2>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Parsed across the latest {heatmap.totalVideosParsed} titles · Weighted against Performance Score (baseline avg:{' '}
            <span className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
              {formatPercent(heatmap.baselinePerformanceScore, 1)}
            </span>
            ). Select any tile to inspect matching videos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Scope filter */}
          <div
            role="group"
            aria-label="Filter keyword types"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#181C24] border border-zinc-200 dark:border-zinc-800"
          >
            {(
              [
                { id: 'all', label: `All (${heatmap.allTerms.length})` },
                { id: 'phrases', label: `Phrases (${heatmap.phrases.length})` },
                { id: 'single', label: `Single Terms (${heatmap.singleTerms.length})` },
              ] as { id: TermScope; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScope(opt.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  scope === opt.id
                    ? 'bg-white dark:bg-[#13161C] text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Sort mode */}
          <label className="inline-flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            <span>Weight by:</span>
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#181C24] text-xs font-medium text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-[#FF7300]"
            >
              <option value="weighted">Weighted Impact (Freq × Score)</option>
              <option value="performance">Avg Performance Score</option>
              <option value="frequency">Title Frequency</option>
            </select>
          </label>
        </div>
      </div>

      {/* Heat scale legend (explicit text + color for accessibility) */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-zinc-600 dark:text-zinc-400 pb-2 border-b border-zinc-100 dark:border-zinc-800">
        <span className="font-medium text-zinc-700 dark:text-zinc-300">Correlation scale:</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs bg-[#4A080B] inline-block" aria-hidden="true" />
          Breakout (≥180% avg score)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-3 h-3 rounded-xs bg-[#FF7300]/25 border border-[#FF7300]/60 inline-block"
            aria-hidden="true"
          />
          High (125%–179%)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-3 h-3 rounded-xs bg-zinc-200 dark:bg-zinc-700 inline-block"
            aria-hidden="true"
          />
          Neutral (85%–124%)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-3 h-3 rounded-xs bg-zinc-50 dark:bg-[#161920] border border-zinc-300 dark:border-zinc-700 inline-block"
            aria-hidden="true"
          />
          Low (&lt;85%)
        </span>
      </div>

      {/* Heatmap Matrix + Interactive Video Drill-Down */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Matrix Tiles */}
        <div className="xl:col-span-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
          {visibleItems.map((item) => {
            const isSelected = selectedItem?.term === item.term;
            return (
              <button
                key={item.term}
                type="button"
                onClick={() => setSelectedTermKey(item.term)}
                aria-pressed={isSelected}
                className={`text-left p-3 rounded-lg border transition-colors cursor-pointer flex flex-col justify-between min-h-[88px] ${getTileClasses(
                  item,
                  isSelected
                )}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-xs leading-snug line-clamp-2">
                    {item.displayTerm}
                  </span>
                  <span className="font-mono text-[10px] opacity-80 shrink-0 tabular-nums">
                    {item.frequency}×
                  </span>
                </div>

                <div className="mt-2 pt-1.5 border-t border-current/15 flex items-baseline justify-between gap-1 text-[11px] font-mono tabular-nums">
                  <span className="font-semibold">
                    {formatPercent(item.averagePerformanceScore, 0)}
                  </span>
                  <span className="opacity-80">
                    {item.performanceLift !== null
                      ? `${item.performanceLift >= 0 ? '+' : ''}${item.performanceLift.toFixed(0)}%`
                      : item.heatTier}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Drill-down inspector */}
        <div className="xl:col-span-4 p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#181C24] space-y-4">
          {selectedItem ? (
            <>
              <div>
                <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  {selectedItem.ngramSize === 1
                    ? 'Single Title Keyword'
                    : `${selectedItem.ngramSize}-Word Title Phrase`}{' '}
                  · {selectedItem.heatTier} correlation
                </div>
                <h3 className="font-display font-bold text-lg text-zinc-900 dark:text-zinc-100 mt-0.5">
                  “{selectedItem.displayTerm}”
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-zinc-500 dark:text-zinc-400">Frequency</div>
                  <div className="font-mono font-semibold text-sm text-zinc-900 dark:text-zinc-100 tabular-nums mt-0.5">
                    {selectedItem.frequency} videos ({selectedItem.percentOfVideos}%)
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500 dark:text-zinc-400">Avg Perf. Score</div>
                  <div className="font-mono font-semibold text-sm text-[#FF7300] tabular-nums mt-0.5">
                    {formatPercent(selectedItem.averagePerformanceScore, 1)}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500 dark:text-zinc-400">Weighted Impact</div>
                  <div className="font-mono font-semibold text-sm text-zinc-900 dark:text-zinc-100 tabular-nums mt-0.5">
                    {selectedItem.weightedImpactScore !== null
                      ? selectedItem.weightedImpactScore.toFixed(2)
                      : 'N/A'}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500 dark:text-zinc-400">Avg Views</div>
                  <div className="font-mono font-semibold text-sm text-zinc-900 dark:text-zinc-100 tabular-nums mt-0.5">
                    {formatCompactNumber(selectedItem.averageViews)}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-700/80">
                <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  Matching Uploads ({selectedItem.matchedVideos.length})
                </div>
                <ul className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {selectedItem.matchedVideos.map((mv) => (
                    <li
                      key={`${selectedItem.term}-${mv.serialNumber}`}
                      className="text-xs pb-2 border-b border-zinc-200/70 dark:border-zinc-800 last:border-0 last:pb-0"
                    >
                      <a
                        href={isSafeHttpUrl(mv.url) ? mv.url : '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-zinc-800 dark:text-zinc-200 hover:text-[#FF7300] inline-flex items-start gap-1 leading-snug"
                      >
                        <span className="line-clamp-2">{mv.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0 mt-0.5 opacity-60" />
                      </a>
                      <div className="mt-1 font-mono text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                        #{mv.serialNumber} · {formatCompactNumber(mv.views)} views · Score:{' '}
                        {formatPercent(mv.performanceScore, 1)}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          ) : (
            <p className="text-xs text-zinc-500">Select a keyword tile to inspect matching videos.</p>
          )}
        </div>
      </div>

      {/* Top Correlated vs Frequent Underperforming Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-zinc-100 dark:border-zinc-800">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-2">
            <TrendingUp className="w-3.5 h-3.5 text-[#FF7300]" />
            <span>Highest Performance-Correlated Terms</span>
          </div>
          <div className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
            {heatmap.topCorrelatedTerms.length > 0 ? (
              heatmap.topCorrelatedTerms.slice(0, 6).map((t, idx) => (
                <React.Fragment key={t.term}>
                  <button
                    type="button"
                    onClick={() => {
                      setScope('all');
                      setSelectedTermKey(t.term);
                    }}
                    className="hover:text-[#FF7300] underline-offset-2 hover:underline cursor-pointer"
                  >
                    {t.displayTerm}{' '}
                    <span className="font-mono text-zinc-500 dark:text-zinc-400">
                      ({formatPercent(t.averagePerformanceScore, 0)}, {t.frequency}×)
                    </span>
                  </button>
                  {idx < Math.min(5, heatmap.topCorrelatedTerms.length - 1) && (
                    <span className="mx-1.5 text-zinc-300 dark:text-zinc-600">·</span>
                  )}
                </React.Fragment>
              ))
            ) : (
              <span>No scored terms available.</span>
            )}
          </div>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-2">
            <TrendingDown className="w-3.5 h-3.5 text-zinc-500" />
            <span>Frequent Terms Below Median Performance</span>
          </div>
          <div className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
            {heatmap.frequentUnderperformingTerms.length > 0 ? (
              heatmap.frequentUnderperformingTerms.map((t, idx) => (
                <React.Fragment key={t.term}>
                  <button
                    type="button"
                    onClick={() => {
                      setScope('all');
                      setSelectedTermKey(t.term);
                    }}
                    className="hover:text-[#FF7300] underline-offset-2 hover:underline cursor-pointer"
                  >
                    {t.displayTerm}{' '}
                    <span className="font-mono text-zinc-500 dark:text-zinc-400">
                      ({formatPercent(t.averagePerformanceScore, 0)}, {t.frequency}×)
                    </span>
                  </button>
                  {idx < heatmap.frequentUnderperformingTerms.length - 1 && (
                    <span className="mx-1.5 text-zinc-300 dark:text-zinc-600">·</span>
                  )}
                </React.Fragment>
              ))
            ) : (
              <span>No recurring underperforming title terms identified in this batch.</span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
