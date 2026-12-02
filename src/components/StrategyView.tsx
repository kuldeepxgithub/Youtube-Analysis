import React from 'react';
import { Info } from 'lucide-react';
import type { ChannelReport } from '../types/analytics';
import { formatCompactNumber, formatPercent } from '../lib/metrics';
import { KeywordHeatmapSection } from './KeywordHeatmapSection';

interface StrategyViewProps {
  report: ChannelReport;
}

export const StrategyView: React.FC<StrategyViewProps> = ({ report }) => {
  const { strategy, keywordHeatmap } = report;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display font-bold text-xl text-zinc-900 dark:text-zinc-100">
          Competitor Content Strategy
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
          Rule-based strategy intelligence derived strictly from publicly observed upload metadata, titles, durations, and calculated performance scores.
        </p>
      </div>

      {/* Interactive Keyword & Phrase Performance Heatmap */}
      <KeywordHeatmapSection heatmap={keywordHeatmap} />

      {/* Core Strategy Snapshot Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Best-Performing Format
          </div>
          <div className="mt-1.5 font-display font-bold text-lg text-zinc-900 dark:text-zinc-100">
            {strategy.bestPerformingFormat?.format || 'N/A'}
          </div>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {strategy.bestPerformingFormat
              ? `${strategy.bestPerformingFormat.videoCount} uploads · Median ${formatCompactNumber(strategy.bestPerformingFormat.medianViews ?? strategy.bestPerformingFormat.averageViews)} views`
              : 'Insufficient format data'}
          </p>
        </div>

        <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Most Successful Duration
          </div>
          <div className="mt-1.5 font-display font-bold text-lg text-zinc-900 dark:text-zinc-100">
            {strategy.bestDurationBucket?.bucket || 'N/A'}
          </div>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {strategy.bestDurationBucket
              ? `Avg ${formatCompactNumber(strategy.bestDurationBucket.averageViews)} views across n=${strategy.bestDurationBucket.videoCount}`
              : 'Duration data unavailable'}
          </p>
        </div>

        <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Content Diversity
          </div>
          <div className="mt-1.5 font-display font-bold text-lg text-zinc-900 dark:text-zinc-100">
            {strategy.contentDiversity.label}{' '}
            <span className="font-mono text-sm font-normal text-zinc-500">
              ({strategy.contentDiversity.scorePercent}%)
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {strategy.contentDiversity.uniqueCategories} distinct primary categories across analyzed batch
          </p>
        </div>

        <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Recent Performance Trend
          </div>
          <div className="mt-1.5 font-display font-bold text-lg text-zinc-900 dark:text-zinc-100">
            {strategy.recentPerformanceTrend.direction}
            {strategy.recentPerformanceTrend.percentChange !== null && (
              <span
                className={`ml-1.5 font-mono text-sm ${
                  strategy.recentPerformanceTrend.percentChange >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                ({strategy.recentPerformanceTrend.percentChange >= 0 ? '+' : ''}
                {strategy.recentPerformanceTrend.percentChange}%)
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {strategy.recentPerformanceTrend.summary}
          </p>
        </div>
      </div>

      {/* Title Signals & Language Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
          <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
            Title Hook & Structural Signals
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 mb-4">
            Share of analyzed titles employing numbers, urgency cues, emotional hooks, or exam terminology.
          </p>

          <div className="grid grid-cols-2 gap-4">
            {[
              {
                label: 'Numbers in Titles',
                pct: strategy.titleSignals.numbersPercent,
                avg: strategy.titleSignals.numbersAvgViews,
              },
              {
                label: 'Urgency Keywords',
                pct: strategy.titleSignals.urgencyPercent,
                avg: strategy.titleSignals.urgencyAvgViews,
              },
              {
                label: 'Emotional Hooks',
                pct: strategy.titleSignals.emotionalHooksPercent,
                avg: strategy.titleSignals.emotionalAvgViews,
              },
              {
                label: 'Exam Keywords',
                pct: strategy.titleSignals.examKeywordsPercent,
                avg: strategy.titleSignals.examAvgViews,
              },
            ].map((sig) => (
              <div
                key={sig.label}
                className="p-3.5 rounded-lg border border-zinc-100 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#181C24]"
              >
                <div className="text-xs text-zinc-500 dark:text-zinc-400">{sig.label}</div>
                <div className="mt-1 font-mono font-semibold text-lg text-zinc-900 dark:text-zinc-100 tabular-nums">
                  {sig.pct.toFixed(1)}%
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
                  Avg views: {formatCompactNumber(sig.avg)}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 pt-4 border-t border-zinc-100 dark:border-zinc-800">
            <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2.5">
              Common Title Patterns Observed
            </h3>
            <ul className="space-y-2 text-xs">
              {strategy.commonTitlePatterns.length > 0 ? (
                strategy.commonTitlePatterns.map((p) => (
                  <li
                    key={p.pattern}
                    className="flex items-center justify-between gap-3 text-zinc-700 dark:text-zinc-300"
                  >
                    <span className="truncate">{p.pattern}</span>
                    <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                      {p.count} ({p.percent}%) · Avg {formatCompactNumber(p.averageViews)}
                    </span>
                  </li>
                ))
              ) : (
                <li className="text-zinc-500">No dominant recurring title structure detected.</li>
              )}
            </ul>
          </div>
        </section>

        {/* Language, Cadence & Duration Breakdown */}
        <section className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] space-y-5">
          <div>
            <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
              Language Mix, Cadence & Runtime Performance
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              {strategy.uploadFrequencySummary}
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
              Title Language Distribution (Hindi / English / Hinglish)
            </h3>
            <div className="space-y-2">
              {strategy.languageBreakdown.map((l) => (
                <div key={l.language}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-zinc-800 dark:text-zinc-200 font-medium">{l.language}</span>
                    <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                      {l.count} videos ({l.percent}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-[#4A080B] dark:bg-[#FF7300]"
                      style={{ width: `${Math.min(100, l.percent)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
            <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2.5">
              Duration Bucket Performance
            </h3>
            {strategy.durationPerformance.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
                      <th className="py-2 pr-3 font-medium">Duration Band</th>
                      <th className="py-2 px-2 font-medium text-right">n</th>
                      <th className="py-2 px-2 font-medium text-right">Avg Views</th>
                      <th className="py-2 pl-2 font-medium text-right">Engagement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                    {strategy.durationPerformance.map((d) => (
                      <tr key={d.bucket}>
                        <td className="py-2 pr-3 text-zinc-800 dark:text-zinc-200">{d.bucket}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-zinc-500">
                          {d.videoCount}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums font-medium text-zinc-900 dark:text-zinc-100">
                          {formatCompactNumber(d.averageViews)}
                        </td>
                        <td className="py-2 pl-2 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                          {formatPercent(d.averageEngagementRate)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-zinc-500">Video duration data unavailable.</p>
            )}
          </div>
        </section>
      </div>

      {/* Recurring Series & Evidence-Based Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
          <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
            Recurring Video Series & Successful Topics
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 mb-4">
            Repeated title naming frameworks and highest-performing thematic clusters.
          </p>

          {strategy.recurringSeries.length > 0 ? (
            <div className="space-y-3 mb-5">
              {strategy.recurringSeries.map((s) => (
                <div
                  key={s.seriesName}
                  className="p-3.5 rounded-lg border border-zinc-100 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#181C24]"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                      {s.seriesName}
                    </span>
                    <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {s.videoCount} videos · Avg {formatCompactNumber(s.averageViews)} views
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">
                    e.g., {s.sampleTitles[0]}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-5">
              No explicit recurring bracket/colon series detected across the latest uploads.
            </p>
          )}

          <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
            <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
              Most Successful Topics by Average Views
            </h3>
            <ul className="space-y-1.5 text-xs">
              {strategy.mostSuccessfulTopics.map((t) => (
                <li key={t.topic} className="flex items-center justify-between gap-2">
                  <span className="text-zinc-800 dark:text-zinc-200 font-medium">{t.topic}</span>
                  <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    {formatCompactNumber(t.averageViews)} avg views (n={t.videoCount})
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
          <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
            Evidence-Based Practical Recommendations
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 mb-4">
            Grounded strictly in the measured competitor upload data.
          </p>

          <div className="space-y-4">
            {strategy.recommendations.map((rec, idx) => (
              <div
                key={idx}
                className="pb-4 border-b border-zinc-100 dark:border-zinc-800 last:border-0 last:pb-0"
              >
                <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                  {idx + 1}. {rec.title}
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1">
                  <span className="font-medium text-zinc-800 dark:text-zinc-200">Evidence:</span>{' '}
                  {rec.evidence}
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1">
                  <span className="font-medium text-[#FF7300]">Action:</span> {rec.action}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Private YouTube Analytics Disclosure */}
      <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#161920] flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-400">
        <Info className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
        <span>{strategy.privateAnalyticsDisclaimer}</span>
      </div>
    </div>
  );
};
