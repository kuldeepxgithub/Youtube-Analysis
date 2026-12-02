import React from 'react';
import { ExternalLink } from 'lucide-react';
import type { ChannelReport } from '../types/analytics';
import { formatCompactNumber, formatPercent } from '../lib/metrics';
import { isSafeHttpUrl } from '../lib/urlParser';

interface CategoriesViewProps {
  report: ChannelReport;
}

export const CategoriesView: React.FC<CategoriesViewProps> = ({ report }) => {
  const { categoryInsights } = report;

  const summaryHighlights = [
    {
      label: 'Most Frequently Uploaded',
      value: categoryInsights.mostFrequentlyUploaded?.category || 'N/A',
      detail: categoryInsights.mostFrequentlyUploaded
        ? `Sample size: ${categoryInsights.mostFrequentlyUploaded.videoCount} videos (${categoryInsights.mostFrequentlyUploaded.percentOfUploads}% of uploads)`
        : 'Insufficient data',
    },
    {
      label: 'Highest-Performing Category',
      value: categoryInsights.highestPerforming?.category || 'N/A',
      detail: categoryInsights.highestPerforming
        ? `Avg ${formatCompactNumber(categoryInsights.highestPerforming.averageViews)} views · n=${categoryInsights.highestPerforming.videoCount}`
        : 'Insufficient data',
    },
    {
      label: 'Lowest-Performing Category',
      value: categoryInsights.lowestPerforming?.category || 'N/A',
      detail: categoryInsights.lowestPerforming
        ? `Avg ${formatCompactNumber(categoryInsights.lowestPerforming.averageViews)} views · n=${categoryInsights.lowestPerforming.videoCount}`
        : 'Insufficient data',
    },
    {
      label: 'High-Engagement Categories',
      value:
        categoryInsights.highEngagementCategories.length > 0
          ? categoryInsights.highEngagementCategories
              .slice(0, 2)
              .map((c) => c.category)
              .join(', ')
          : 'N/A',
      detail:
        categoryInsights.highEngagementCategories[0]?.engagementRate !== null &&
        categoryInsights.highEngagementCategories[0]?.engagementRate !== undefined
          ? `Top: ${categoryInsights.highEngagementCategories[0].engagementRate.toFixed(2)}% (n=${categoryInsights.highEngagementCategories[0].videoCount})`
          : 'Requires complete likes & comments',
    },
    {
      label: 'Potential Underserved Categories',
      value:
        categoryInsights.underservedCategories.length > 0
          ? categoryInsights.underservedCategories
              .slice(0, 2)
              .map((c) => c.category)
              .join(', ')
          : 'None detected',
      detail:
        categoryInsights.underservedCategories[0]
          ? `High avg views (${formatCompactNumber(categoryInsights.underservedCategories[0].averageViews)}) with n=${categoryInsights.underservedCategories[0].videoCount}`
          : 'No low-volume outperformers detected',
    },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display font-bold text-xl text-zinc-900 dark:text-zinc-100">
          Content Category Performance
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
          App-generated local category estimates · Videos may belong to multiple relevant categories; inspect sample size (n) before drawing conclusions.
        </p>
      </div>

      {/* 5 Category Insight Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
        {summaryHighlights.map((item) => (
          <div
            key={item.label}
            className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]"
          >
            <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {item.label}
            </div>
            <div className="mt-1.5 font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100 line-clamp-2">
              {item.value}
            </div>
            <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
              {item.detail}
            </div>
          </div>
        ))}
      </div>

      {/* Category Performance Table */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
          <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
            Category Breakdown ({categoryInsights.rows.length} categories)
          </h2>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Sample size shown for every row
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-[#181C24] text-zinc-500 dark:text-zinc-400">
                <th className="py-3 px-4 font-medium">Content Category</th>
                <th className="py-3 px-4 font-medium text-right">Videos (n)</th>
                <th className="py-3 px-4 font-medium text-right">% of Uploads</th>
                <th className="py-3 px-4 font-medium text-right">Total Views</th>
                <th className="py-3 px-4 font-medium text-right">Avg Views</th>
                <th className="py-3 px-4 font-medium text-right">Median Views</th>
                <th className="py-3 px-4 font-medium text-right">Avg Likes</th>
                <th className="py-3 px-4 font-medium text-right">Avg Comments</th>
                <th className="py-3 px-4 font-medium text-right">Engagement</th>
                <th className="py-3 px-4 font-medium">Highest-Performing Video</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {categoryInsights.rows.map((row) => (
                <tr
                  key={row.category}
                  className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 transition-colors"
                >
                  <td className="py-3 px-4 font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                    {row.category}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                    {row.videoCount}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                    {row.percentOfUploads.toFixed(1)}%
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                    {formatCompactNumber(row.totalViews)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-zinc-900 dark:text-zinc-100">
                    {formatCompactNumber(row.averageViews)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                    {formatCompactNumber(row.medianViews)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                    {formatCompactNumber(row.averageLikes)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                    {formatCompactNumber(row.averageComments)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                    {formatPercent(row.engagementRate)}
                  </td>
                  <td className="py-3 px-4 min-w-[220px] max-w-[300px]">
                    {row.highestPerformingVideo ? (
                      <a
                        href={
                          isSafeHttpUrl(row.highestPerformingVideo.url)
                            ? row.highestPerformingVideo.url
                            : '#'
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-start gap-1 text-zinc-700 dark:text-zinc-300 hover:text-[#FF7300] leading-snug"
                      >
                        <span className="line-clamp-1">{row.highestPerformingVideo.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0 mt-0.5 opacity-60" />
                      </a>
                    ) : (
                      'N/A'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
