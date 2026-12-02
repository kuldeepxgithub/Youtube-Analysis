import React, { useState } from 'react';
import { ExternalLink, Info, Plus, Check } from 'lucide-react';
import type { ChannelReport, ContentFormat } from '../types/analytics';
import {
  formatCompactNumber,
  formatDuration,
  formatExactNumber,
  formatPercent,
} from '../lib/metrics';
import { isSafeHttpUrl } from '../lib/urlParser';

interface OverviewViewProps {
  report: ChannelReport;
  isInComparison: boolean;
  canAddComparison: boolean;
  onToggleComparison: () => void;
}

const FORMAT_LIST: ContentFormat[] = ['Long-form', 'Short', 'Livestream'];

export const OverviewView: React.FC<OverviewViewProps> = ({
  report,
  isInComparison,
  canAddComparison,
  onToggleComparison,
}) => {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const { channel, kpis, niche } = report;

  const sourceLabel =
    report.source === 'public-youtube-web'
      ? 'Public YouTube Metadata + RSS'
      : report.source === 'public-youtube-rss'
        ? 'Public YouTube Atom RSS'
        : report.source === 'manual-csv'
          ? 'Manual CSV Import'
          : 'Manual Pasted Data';

  const kpiCards: { label: string; value: string; sub: string }[] = [
    {
      label: 'Videos Analyzed',
      value: String(kpis.totalVideosAnalyzed),
      sub: 'Completed uploads',
    },
    {
      label: 'Total Views',
      value: formatCompactNumber(kpis.totalViews),
      sub: `${kpis.videosWithViews}/${kpis.totalVideosAnalyzed} with counts`,
    },
    {
      label: 'Average Views',
      value: formatCompactNumber(kpis.averageViews),
      sub: formatExactNumber(kpis.averageViews),
    },
    {
      label: 'Median Views',
      value: formatCompactNumber(kpis.medianViews),
      sub: 'Outlier-resistant',
    },
    {
      label: 'Highest Views',
      value: formatCompactNumber(kpis.highestViews),
      sub: formatExactNumber(kpis.highestViews),
    },
    {
      label: 'Lowest Views',
      value: formatCompactNumber(kpis.lowestViews),
      sub: formatExactNumber(kpis.lowestViews),
    },
    {
      label: 'Total Likes',
      value: formatCompactNumber(kpis.totalLikes),
      sub: `${kpis.videosWithLikes} with likes`,
    },
    {
      label: 'Average Likes',
      value: formatCompactNumber(kpis.averageLikes),
      sub: formatExactNumber(kpis.averageLikes),
    },
    {
      label: 'Total Comments',
      value: formatCompactNumber(kpis.totalComments),
      sub: `${kpis.videosWithComments} with comments`,
    },
    {
      label: 'Average Comments',
      value: formatCompactNumber(kpis.averageComments),
      sub: formatExactNumber(kpis.averageComments),
    },
    {
      label: 'Avg Engagement Rate',
      value: formatPercent(kpis.averageEngagementRate),
      sub: `${kpis.videosWithEngagement} complete records`,
    },
    {
      label: 'Avg Video Duration',
      value: formatDuration(kpis.averageDurationSeconds),
      sub: 'With runtime data',
    },
    {
      label: 'Upload Frequency',
      value:
        kpis.uploadFrequencyPerWeek !== null
          ? `${kpis.uploadFrequencyPerWeek.toFixed(1)} / wk`
          : 'N/A',
      sub: 'From publish dates',
    },
    {
      label: 'Avg Views Per Day',
      value: formatCompactNumber(kpis.averageViewsPerDay),
      sub: 'Min 1-day basis',
    },
  ];

  const initials = channel.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="space-y-8">
      {/* Channel Profile Overview */}
      <section className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="flex items-start gap-4 min-w-0">
            {channel.avatarUrl && isSafeHttpUrl(channel.avatarUrl) && !avatarFailed ? (
              <img
                src={channel.avatarUrl}
                alt={`${channel.name} profile`}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-16 h-16 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
              />
            ) : (
              <div
                aria-hidden="true"
                className="w-16 h-16 rounded-full bg-[#4A080B] text-white flex items-center justify-center font-display font-bold text-lg shrink-0"
              >
                {initials || 'YT'}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="font-display font-bold text-2xl text-zinc-900 dark:text-zinc-100 truncate">
                  {channel.name}
                </h1>
                {channel.handle && (
                  <span className="text-sm font-mono text-zinc-500 dark:text-zinc-400">
                    {channel.handle}
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                <a
                  href={isSafeHttpUrl(channel.url) ? channel.url : '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#FF7300] hover:underline font-medium break-all max-w-full"
                >
                  <span>{channel.url}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
                <span aria-hidden="true">·</span>
                <span>Analyzed {new Date(report.analyzedAt).toLocaleString()}</span>
                <span aria-hidden="true">·</span>
                <span>Source: {sourceLabel}</span>
              </div>

              {channel.description && (
                <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed max-w-3xl line-clamp-3">
                  {channel.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleComparison}
              disabled={!isInComparison && !canAddComparison}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                isInComparison
                  ? 'border-[#FF7300] bg-[#FF7300]/10 text-[#4A080B] dark:text-orange-300'
                  : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#181C24] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-40'
              }`}
            >
              {isInComparison ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{isInComparison ? 'In Comparison' : 'Add to Comparison'}</span>
            </button>
          </div>
        </div>

        {/* Channel Metadata Grid — Actual Public Data vs App-Generated Estimates */}
        <div className="mt-6 pt-6 border-t border-zinc-100 dark:border-zinc-800 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-4">
          <div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">Subscribers</div>
            <div className="mt-1 font-mono font-semibold text-sm text-zinc-900 dark:text-zinc-100 tabular-nums">
              {channel.subscriberCount !== null
                ? formatCompactNumber(channel.subscriberCount)
                : channel.subscriberText || 'N/A'}
            </div>
            <div className="text-[11px] text-zinc-400 dark:text-zinc-500">Actual public</div>
          </div>

          <div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">Total Views</div>
            <div className="mt-1 font-mono font-semibold text-sm text-zinc-900 dark:text-zinc-100 tabular-nums">
              {formatCompactNumber(channel.totalViews)}
            </div>
            <div className="text-[11px] text-zinc-400 dark:text-zinc-500">Actual public</div>
          </div>

          <div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">Total Videos</div>
            <div className="mt-1 font-mono font-semibold text-sm text-zinc-900 dark:text-zinc-100 tabular-nums">
              {formatExactNumber(channel.totalVideos)}
            </div>
            <div className="text-[11px] text-zinc-400 dark:text-zinc-500">Actual public</div>
          </div>

          <div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">Created Date</div>
            <div className="mt-1 font-mono font-semibold text-sm text-zinc-900 dark:text-zinc-100 tabular-nums">
              {channel.createdDate || 'N/A'}
            </div>
            <div className="text-[11px] text-zinc-400 dark:text-zinc-500">Actual public</div>
          </div>

          <div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">Primary Niche</div>
            <div className="mt-1 font-semibold text-sm text-[#4A080B] dark:text-orange-300">
              {niche.primaryNiche}
            </div>
            <div className="text-[11px] text-zinc-400 dark:text-zinc-500">
              Estimate · {niche.confidencePercent}%
            </div>
          </div>

          <div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">Secondary Niches</div>
            <div className="mt-1 text-sm font-medium text-zinc-800 dark:text-zinc-200 truncate">
              {niche.secondaryNiches.length > 0 ? niche.secondaryNiches.join(', ') : 'None'}
            </div>
            <div className="text-[11px] text-zinc-400 dark:text-zinc-500">App estimate</div>
          </div>

          <div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">Language</div>
            <div className="mt-1 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {niche.contentLanguage}
            </div>
            <div className="text-[11px] text-zinc-400 dark:text-zinc-500">App estimate</div>
          </div>

          <div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">Content Format</div>
            <div className="mt-1 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {niche.dominantFormat}
            </div>
            <div className="text-[11px] text-zinc-400 dark:text-zinc-500">Calculated</div>
          </div>
        </div>
      </section>

      {/* 14 Core KPI Cards */}
      <section>
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-4">
          <h2 className="font-display font-semibold text-lg text-zinc-900 dark:text-zinc-100">
            Key Performance Indicators
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Calculated metrics across latest {kpis.totalVideosAnalyzed} completed uploads · Missing counts preserved as N/A
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
          {kpiCards.map((card) => (
            <div
              key={card.label}
              className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] flex flex-col justify-between"
            >
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 leading-snug">
                {card.label}
              </div>
              <div className="mt-2 font-mono font-semibold text-xl text-zinc-900 dark:text-zinc-100 tabular-nums">
                {card.value}
              </div>
              <div className="mt-1 text-[11px] text-zinc-400 dark:text-zinc-500">
                {card.sub}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Separate Performance Metrics by Format (Long-form vs Shorts vs Livestreams) */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
              Format-Separated Performance Metrics
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Long-form videos, YouTube Shorts, and completed livestreams are separated to prevent skewed averages.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#181C24] text-xs font-medium text-zinc-500 dark:text-zinc-400">
                <th className="py-3 px-4">Format</th>
                <th className="py-3 px-4 text-right">Videos</th>
                <th className="py-3 px-4 text-right">Total Views</th>
                <th className="py-3 px-4 text-right">Avg Views</th>
                <th className="py-3 px-4 text-right">Median Views</th>
                <th className="py-3 px-4 text-right">Avg Likes</th>
                <th className="py-3 px-4 text-right">Avg Comments</th>
                <th className="py-3 px-4 text-right">Avg Engagement</th>
                <th className="py-3 px-4 text-right">Avg Duration</th>
                <th className="py-3 px-4 text-right">Views / Day</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {FORMAT_LIST.map((fmt) => {
                const m = kpis.byFormat[fmt];
                return (
                  <tr
                    key={fmt}
                    className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 transition-colors"
                  >
                    <td className="py-3 px-4 font-medium text-zinc-900 dark:text-zinc-100">
                      {fmt === 'Short' ? 'YouTube Shorts' : fmt === 'Livestream' ? 'Completed Livestreams' : 'Long-form Videos'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                      {m.videoCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                      {formatCompactNumber(m.totalViews)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-zinc-900 dark:text-zinc-100">
                      {formatCompactNumber(m.averageViews)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                      {formatCompactNumber(m.medianViews)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                      {formatCompactNumber(m.averageLikes)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                      {formatCompactNumber(m.averageComments)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                      {formatPercent(m.averageEngagementRate)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                      {formatDuration(m.averageDurationSeconds)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                      {formatCompactNumber(m.averageViewsPerDay)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Channel Niche Identification & Advanced Education Classification */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
              Channel Niche Identification
            </h2>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              App-generated estimate · {niche.confidenceLabel} ({niche.confidencePercent}%)
            </span>
          </div>

          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
            {niche.disclaimer}
          </p>

          <div className="mt-5 space-y-3">
            {niche.distribution.length > 0 ? (
              niche.distribution.map((item, idx) => (
                <div key={item.niche}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-zinc-800 dark:text-zinc-200">
                      {item.niche}
                      {idx === 0 && (
                        <span className="ml-1.5 text-[#FF7300] font-normal">Primary</span>
                      )}
                    </span>
                    <span className="font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                      {item.percentage.toFixed(1)}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        idx === 0 ? 'bg-[#FF7300]' : 'bg-[#4A080B]/70 dark:bg-zinc-500'
                      }`}
                      style={{ width: `${Math.min(100, item.percentage)}%` }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Insufficient keyword signals to compute niche distribution.
              </p>
            )}
          </div>

          {niche.topTopics.length > 0 && (
            <div className="mt-6 pt-4 border-t border-zinc-100 dark:border-zinc-800">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">
                Most Frequently Covered Topics
              </div>
              <div className="text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed">
                {niche.topTopics.map((t, i) => (
                  <React.Fragment key={t.topic}>
                    <span>
                      {t.topic}{' '}
                      <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                        ({t.count})
                      </span>
                    </span>
                    {i < niche.topTopics.length - 1 && (
                      <span className="mx-2 text-zinc-300 dark:text-zinc-600" aria-hidden="true">
                        ·
                      </span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right column: Education Intelligence OR Data Provenance & Availability */}
        <div className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] flex flex-col justify-between gap-6">
          {niche.isEducationChannel && niche.educationSummary ? (
            <div>
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
                  Education Channel Taxonomy
                </h2>
                <span className="text-xs text-[#FF7300] font-medium">
                  Multi-label local classifier
                </span>
              </div>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Detected boards, exams, subjects, and instructional video purposes across analyzed uploads.
              </p>

              <div className="mt-4 space-y-4">
                <div>
                  <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                    Boards & Examinations
                  </div>
                  <div className="text-sm text-zinc-800 dark:text-zinc-200">
                    {niche.educationSummary.boardsAndExams.length > 0
                      ? niche.educationSummary.boardsAndExams
                          .map((b) => `${b.name} (${b.count})`)
                          .join(' · ')
                      : 'No specific board or exam detected'}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                    Subjects Covered
                  </div>
                  <div className="text-sm text-zinc-800 dark:text-zinc-200">
                    {niche.educationSummary.subjects.length > 0
                      ? niche.educationSummary.subjects
                          .map((s) => `${s.name} (${s.count})`)
                          .join(' · ')
                      : 'No specific academic subject detected'}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                    Instructional Purpose
                  </div>
                  <div className="text-sm text-zinc-800 dark:text-zinc-200">
                    {niche.educationSummary.purposes.length > 0
                      ? niche.educationSummary.purposes
                          .map((p) => `${p.name} (${p.count})`)
                          .join(' · ')
                      : 'General educational videos'}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div>
              <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
                Data Provenance & Accuracy Notes
              </h2>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Clear separation between actual public values, calculated metrics, and local estimates.
              </p>
              <ul className="mt-4 space-y-2 text-sm text-zinc-700 dark:text-zinc-300">
                {report.availabilityNotes.map((note, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <Info className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Availability & Limitations summary */}
          <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
            <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">
              Data Availability & Scope Disclosures
            </div>
            <ul className="space-y-1 text-xs text-zinc-500 dark:text-zinc-400">
              {niche.isEducationChannel &&
                report.availabilityNotes.slice(0, 3).map((note, idx) => (
                  <li key={`av-${idx}`}>• {note}</li>
                ))}
              {report.limitations.slice(0, 3).map((lim, idx) => (
                <li key={`lim-${idx}`}>• {lim}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
};
