import React, { useMemo, useState } from 'react';
import { ArrowUpDown, ExternalLink, Film, Search } from 'lucide-react';
import type {
  AnalyzedVideo,
  ChannelReport,
  PerformanceTier,
  VideoFilterType,
} from '../types/analytics';
import {
  computeKPISummary,
  formatCompactNumber,
  formatDateShort,
  formatPercent,
} from '../lib/metrics';
import { isSafeHttpUrl } from '../lib/urlParser';
import { ChartsGrid } from './ChartsGrid';

interface VideoAnalyticsViewProps {
  report: ChannelReport;
  theme: 'light' | 'dark';
}

type SortKey =
  | 'serialNumber'
  | 'title'
  | 'publishedAt'
  | 'daysSincePublication'
  | 'durationSeconds'
  | 'format'
  | 'primaryCategory'
  | 'views'
  | 'likes'
  | 'comments'
  | 'engagementRate'
  | 'viewsPerDay'
  | 'performanceScore';

const FILTER_OPTIONS: { id: VideoFilterType; label: string }[] = [
  { id: 'all', label: 'All uploads' },
  { id: 'Long-form', label: 'Long-form videos' },
  { id: 'Short', label: 'YouTube Shorts' },
  { id: 'Livestream', label: 'Completed livestreams' },
];

function getPerformanceColorClass(tier: PerformanceTier): string {
  switch (tier) {
    case 'Breakout':
      return 'text-[#FF7300] font-semibold';
    case 'High-performing':
      return 'text-emerald-700 dark:text-emerald-400 font-semibold';
    case 'Normal':
      return 'text-zinc-700 dark:text-zinc-300';
    case 'Underperforming':
      return 'text-red-700 dark:text-red-400';
    default:
      return 'text-zinc-400 dark:text-zinc-500';
  }
}

export const VideoAnalyticsView: React.FC<VideoAnalyticsViewProps> = ({
  report,
  theme,
}) => {
  const [formatFilter, setFormatFilter] = useState<VideoFilterType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('serialNumber');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [failedThumbs, setFailedThumbs] = useState<Record<string, boolean>>({});

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return report.videos.filter((v) => {
      if (formatFilter !== 'all' && v.format !== formatFilter) return false;
      if (
        q &&
        !v.title.toLowerCase().includes(q) &&
        !v.primaryCategory.toLowerCase().includes(q) &&
        !(v.secondaryCategory || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [report.videos, formatFilter, searchQuery]);

  const sortedVideos = useMemo(() => {
    const copy = [...filteredVideos];
    const dir = sortDir === 'asc' ? 1 : -1;

    copy.sort((a, b) => {
      const getVal = (v: AnalyzedVideo): string | number | null => {
        if (sortKey === 'publishedAt') {
          return v.publishedAt ? new Date(v.publishedAt).getTime() : null;
        }
        return v[sortKey] as string | number | null;
      };
      const va = getVal(a);
      const vb = getVal(b);
      if (va === null && vb === null) return 0;
      if (va === null) return 1;
      if (vb === null) return -1;
      if (typeof va === 'string' && typeof vb === 'string') {
        return va.localeCompare(vb) * dir;
      }
      return ((va as number) - (vb as number)) * dir;
    });

    return copy;
  }, [filteredVideos, sortKey, sortDir]);

  const filteredKPIs = useMemo(
    () => computeKPISummary(filteredVideos, 'all'),
    [filteredVideos]
  );

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'serialNumber' || key === 'title' ? 'asc' : 'desc');
    }
  };

  const renderSortHeader = (key: SortKey, label: string, alignRight = false) => (
    <th
      className={`py-3 px-3 font-medium whitespace-nowrap ${
        alignRight ? 'text-right' : 'text-left'
      }`}
    >
      <button
        type="button"
        onClick={() => handleSort(key)}
        className={`inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer ${
          sortKey === key ? 'text-[#FF7300]' : ''
        }`}
      >
        <span>{label}</span>
        <ArrowUpDown className="w-3 h-3 shrink-0" />
      </button>
    </th>
  );

  return (
    <div className="space-y-8">
      {/* Filter & Search Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-xl text-zinc-900 dark:text-zinc-100">
            Latest 20 Videos — Detailed Analytics
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Sorted newest to oldest · Showing {sortedVideos.length} of {report.videos.length} completed uploads · Avg views: {formatCompactNumber(filteredKPIs.averageViews)} · Median: {formatCompactNumber(filteredKPIs.medianViews)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Segmented format filter */}
          <div
            role="group"
            aria-label="Filter videos by content format"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#181C24] border border-zinc-200 dark:border-zinc-800"
          >
            {FILTER_OPTIONS.map((opt) => {
              const count =
                opt.id === 'all'
                  ? report.videos.length
                  : report.videos.filter((v) => v.format === opt.id).length;
              const active = formatFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFormatFilter(opt.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#13161C] text-zinc-900 dark:text-zinc-100 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {opt.label} ({count})
                </button>
              );
            })}
          </div>

          {/* Live search */}
          <div className="relative">
            <label htmlFor="video-table-search" className="sr-only">
              Filter videos by title or category
            </label>
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="video-table-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title or category…"
              className="h-9 pl-8 pr-3 w-56 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#13161C] text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-[#FF7300]"
            />
          </div>
        </div>
      </div>

      {/* 17-Column Sortable Table */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-[#181C24] text-zinc-500 dark:text-zinc-400">
                {renderSortHeader('serialNumber', '#')}
                <th className="py-3 px-3 font-medium whitespace-nowrap">Thumbnail</th>
                {renderSortHeader('title', 'Video Title')}
                <th className="py-3 px-3 font-medium whitespace-nowrap">Video URL</th>
                {renderSortHeader('publishedAt', 'Published')}
                {renderSortHeader('daysSincePublication', 'Days', true)}
                {renderSortHeader('durationSeconds', 'Duration', true)}
                {renderSortHeader('format', 'Format')}
                {renderSortHeader('primaryCategory', 'Primary Category')}
                <th className="py-3 px-3 font-medium whitespace-nowrap">Secondary Category</th>
                {renderSortHeader('views', 'Views', true)}
                {renderSortHeader('likes', 'Likes', true)}
                {renderSortHeader('comments', 'Comments', true)}
                {renderSortHeader('engagementRate', 'Engagement', true)}
                {renderSortHeader('viewsPerDay', 'Views / Day', true)}
                {renderSortHeader('performanceScore', 'Perf. Score', true)}
                <th className="py-3 px-3 font-medium whitespace-nowrap">Classification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {sortedVideos.length === 0 ? (
                <tr>
                  <td
                    colSpan={17}
                    className="py-10 px-4 text-center text-sm text-zinc-500 dark:text-zinc-400"
                  >
                    No videos match your selected filter criteria.
                  </td>
                </tr>
              ) : (
                sortedVideos.map((v) => {
                  const safeLink = isSafeHttpUrl(v.url) ? v.url : '#';
                  const hasThumb =
                    v.thumbnailUrl && isSafeHttpUrl(v.thumbnailUrl) && !failedThumbs[v.videoId];

                  return (
                    <tr
                      key={v.videoId}
                      className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-3 font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                        {v.serialNumber}
                      </td>
                      <td className="py-2.5 px-3">
                        <a
                          href={safeLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Watch ${v.title} on YouTube`}
                          className="block w-20 h-11 rounded overflow-hidden border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 shrink-0"
                        >
                          {hasThumb ? (
                            <img
                              src={v.thumbnailUrl!}
                              alt={v.title}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onLoad={(e) => {
                                if (
                                  e.currentTarget.naturalWidth <= 120 &&
                                  e.currentTarget.naturalHeight <= 90
                                ) {
                                  setFailedThumbs((prev) => ({ ...prev, [v.videoId]: true }));
                                }
                              }}
                              onError={() =>
                                setFailedThumbs((prev) => ({ ...prev, [v.videoId]: true }))
                              }
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-zinc-400">
                              <Film className="w-4 h-4" />
                            </div>
                          )}
                        </a>
                      </td>
                      <td className="py-2.5 px-3 min-w-[240px] max-w-[320px]">
                        <a
                          href={safeLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-zinc-900 dark:text-zinc-100 hover:text-[#FF7300] transition-colors line-clamp-2 leading-snug"
                        >
                          {v.title}
                        </a>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <a
                          href={safeLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400 hover:text-[#FF7300] font-mono text-[11px]"
                        >
                          <span>Watch</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                        {formatDateShort(v.publishedAt)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                        {v.daysSincePublication !== null ? v.daysSincePublication : 'N/A'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                        {v.durationFormatted}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-zinc-700 dark:text-zinc-300">
                        {v.format}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-zinc-800 dark:text-zinc-200 font-medium">
                        {v.primaryCategory}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-zinc-500 dark:text-zinc-400">
                        {v.secondaryCategory || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        {formatCompactNumber(v.views)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {formatCompactNumber(v.likes)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {formatCompactNumber(v.comments)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {formatPercent(v.engagementRate)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {formatCompactNumber(v.viewsPerDay)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        {formatPercent(v.performanceScore, 1)}
                      </td>
                      <td
                        className={`py-2.5 px-3 whitespace-nowrap ${getPerformanceColorClass(
                          v.performanceClassification
                        )}`}
                      >
                        {v.performanceClassification}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Interactive Visual Analytics (All 10 charts updating automatically with active filter) */}
      <section>
        <div className="mb-4">
          <h2 className="font-display font-semibold text-lg text-zinc-900 dark:text-zinc-100">
            Visual Analytics
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Charts automatically reflect your active format filter and search selection.
          </p>
        </div>
        <ChartsGrid
          videos={sortedVideos}
          allChannelVideos={report.videos}
          theme={theme}
        />
      </section>
    </div>
  );
};
