import React, { useState } from 'react';
import { Check, Copy, Info } from 'lucide-react';
import type { ChannelReport } from '../types/analytics';
import { formatCompactNumber } from '../lib/metrics';

interface OpportunitiesViewProps {
  report: ChannelReport;
}

export const OpportunitiesView: React.FC<OpportunitiesViewProps> = ({ report }) => {
  const { opportunities } = report;
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const handleCopyTitle = async (idx: number, title: string) => {
    try {
      await navigator.clipboard.writeText(title);
      setCopiedIndex(idx);
      setTimeout(() => setCopiedIndex(null), 1600);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display font-bold text-xl text-zinc-900 dark:text-zinc-100">
          Content Opportunities
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
          Actionable hypotheses derived from competitor upload frequency, engagement differentials, and observed title structures.
        </p>
      </div>

      {/* Top 4 Opportunity Quadrants */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* High-performing topics with fewer uploads */}
        <section className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
          <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
            High-Performing Topics With Fewer Uploads
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 mb-4">
            Categories outperforming the channel median while representing a small share of recent uploads.
          </p>
          {opportunities.highPerformingUnderuploaded.length > 0 ? (
            <ul className="space-y-3">
              {opportunities.highPerformingUnderuploaded.map((item) => (
                <li
                  key={item.category}
                  className="pb-3 border-b border-zinc-100 dark:border-zinc-800 last:border-0 last:pb-0"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                      {item.category}
                    </span>
                    <span className="font-mono text-xs text-[#FF7300] tabular-nums">
                      Avg {formatCompactNumber(item.averageViews)} · n={item.videoCount}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">{item.rationale}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              No clear low-volume outperforming categories identified in this batch.
            </p>
          )}
        </section>

        {/* High-engagement topics */}
        <section className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
          <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
            Topics With Comparatively High Engagement
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 mb-4">
            Categories driving above-average likes and comments relative to view count.
          </p>
          {opportunities.highEngagementTopics.length > 0 ? (
            <ul className="space-y-3">
              {opportunities.highEngagementTopics.map((item) => (
                <li
                  key={item.category}
                  className="pb-3 border-b border-zinc-100 dark:border-zinc-800 last:border-0 last:pb-0"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                      {item.category}
                    </span>
                    <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {item.engagementRate.toFixed(2)}% · n={item.videoCount}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">{item.rationale}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Requires publicly available likes and comments to rank category engagement rates.
            </p>
          )}
        </section>

        {/* Potential content gaps */}
        <section className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
          <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
            Potential Content Gaps
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 mb-4">
            High-intent formats or audience needs underrepresented in the analyzed uploads.
          </p>
          <ul className="space-y-3">
            {opportunities.contentGaps.map((g, idx) => (
              <li
                key={idx}
                className="pb-3 border-b border-zinc-100 dark:border-zinc-800 last:border-0 last:pb-0"
              >
                <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                  {g.gap}
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">{g.rationale}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Repeatable Formats & Series Ideas */}
        <section className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] space-y-5">
          <div>
            <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
              Repeatable Formats & Series Ideas
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Formats showing consistency plus structured series concepts to test.
            </p>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Repeatable Formats
            </h3>
            {opportunities.repeatableFormats.map((f, idx) => (
              <div key={idx} className="text-xs text-zinc-700 dark:text-zinc-300">
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">{f.format}:</span>{' '}
                {f.evidence}
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-2.5">
            <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Potential Video Series Ideas
            </h3>
            {opportunities.videoSeriesIdeas.map((s, idx) => (
              <div key={idx} className="text-xs">
                <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {s.seriesTitle}
                </div>
                <div className="text-zinc-500 dark:text-zinc-400 mt-0.5">{s.basis}</div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Strong Title Structures & Recommended Topics to Test */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
          <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100 mb-3">
            Strong Observed Title Structures
          </h2>
          {opportunities.strongTitleStructures.length > 0 ? (
            <ul className="space-y-3 text-xs">
              {opportunities.strongTitleStructures.map((st, idx) => (
                <li
                  key={idx}
                  className="pb-3 border-b border-zinc-100 dark:border-zinc-800 last:border-0 last:pb-0"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {st.structure}
                    </span>
                    <span className="font-mono text-zinc-500 tabular-nums shrink-0">
                      Avg {formatCompactNumber(st.averageViews)}
                    </span>
                  </div>
                  <p className="text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-1">
                    Observed: “{st.exampleObserved}”
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-zinc-500">Not enough titles to rank structural patterns.</p>
          )}
        </section>

        <section className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
          <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100 mb-3">
            Recommended Topics to Test
          </h2>
          <ul className="space-y-3 text-xs">
            {opportunities.recommendedTopicsToTest.map((t, idx) => (
              <li
                key={idx}
                className="pb-3 border-b border-zinc-100 dark:border-zinc-800 last:border-0 last:pb-0"
              >
                <div className="font-semibold text-zinc-900 dark:text-zinc-100">{t.topic}</div>
                <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">{t.reason}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Ten Suggested Video Titles */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
            10 Suggested Video Titles to Test
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Generated locally from observed topic demand and title structures — treat as test hypotheses rather than guaranteed performers.
          </p>
        </div>

        <ol className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
          {opportunities.suggestedTitles.map((item) => (
            <li
              key={item.index}
              className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 transition-colors"
            >
              <div className="min-w-0">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono text-xs font-semibold text-[#FF7300] tabular-nums shrink-0">
                    {String(item.index).padStart(2, '0')}.
                  </span>
                  <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {item.title}
                  </span>
                </div>
                <div className="mt-1 pl-7 text-xs text-zinc-500 dark:text-zinc-400">
                  <span>{item.targetCategory}</span>
                  <span className="mx-2" aria-hidden="true">·</span>
                  <span>{item.patternUsed}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleCopyTitle(item.index, item.title)}
                aria-label={`Copy suggested title ${item.index}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedIndex === item.index ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Title</span>
                  </>
                )}
              </button>
            </li>
          ))}
        </ol>
      </section>

      {/* Non-Guarantee Disclaimer */}
      <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#161920] flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-400">
        <Info className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
        <span>{opportunities.disclaimer}</span>
      </div>
    </div>
  );
};
