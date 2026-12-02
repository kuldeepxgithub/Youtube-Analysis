import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import type { AnalyzedVideo } from '../types/analytics';
import { computeCategoryInsights } from '../lib/categoryAnalysis';
import {
  computeKPISummary,
  formatCompactNumber,
  formatDateShort,
  formatDuration,
  isValidNumber,
} from '../lib/metrics';

interface ChartsGridProps {
  videos: AnalyzedVideo[];
  allChannelVideos: AnalyzedVideo[];
  theme: 'light' | 'dark';
}

const CHART_COLORS = [
  '#FF7300',
  '#4A080B',
  '#D97706',
  '#7C2D12',
  '#52525B',
  '#A16207',
  '#991B1B',
  '#71717A',
];

function truncateLabel(text: string, max = 22): string {
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export const ChartsGrid: React.FC<ChartsGridProps> = ({
  videos,
  allChannelVideos,
  theme,
}) => {
  const isDark = theme === 'dark';
  const gridStroke = isDark ? '#27272A' : '#E4E4E7';
  const axisColor = isDark ? '#A1A1AA' : '#52525B';
  const tooltipStyle = {
    backgroundColor: isDark ? '#181C24' : '#FFFFFF',
    borderColor: isDark ? '#3F3F46' : '#E4E4E7',
    borderRadius: '8px',
    fontSize: '12px',
    color: isDark ? '#F4F4F5' : '#18181B',
  };

  // 1. Video-wise view comparison
  const viewsData = useMemo(
    () =>
      videos.map((v) => ({
        name: `#${v.serialNumber}`,
        fullTitle: v.title,
        views: v.views ?? 0,
        hasViews: isValidNumber(v.views),
      })),
    [videos]
  );

  // 2. Likes and comments comparison
  const likesCommentsData = useMemo(
    () =>
      videos
        .filter((v) => isValidNumber(v.likes) || isValidNumber(v.comments))
        .map((v) => ({
          name: `#${v.serialNumber}`,
          fullTitle: v.title,
          likes: v.likes ?? 0,
          comments: v.comments ?? 0,
        })),
    [videos]
  );

  // 3 & 4. Category distribution & Avg views by category (recomputed dynamically for filtered videos!)
  const categoryStats = useMemo(() => computeCategoryInsights(videos), [videos]);

  const categoryDistributionData = useMemo(
    () =>
      categoryStats.rows.slice(0, 8).map((r) => ({
        name: truncateLabel(r.category, 20),
        fullName: r.category,
        count: r.videoCount,
        percent: r.percentOfUploads,
      })),
    [categoryStats]
  );

  const avgViewsByCategoryData = useMemo(
    () =>
      categoryStats.rows
        .filter((r) => isValidNumber(r.averageViews))
        .sort((a, b) => (b.averageViews ?? 0) - (a.averageViews ?? 0))
        .slice(0, 8)
        .map((r) => ({
          name: truncateLabel(r.category, 18),
          fullName: r.category,
          avgViews: Math.round(r.averageViews ?? 0),
          sampleSize: r.videoCount,
        })),
    [categoryStats]
  );

  // 5. Upload frequency timeline (grouped by week or date bucket chronologically)
  const timelineData = useMemo(() => {
    const dated = videos
      .filter((v) => v.publishedAt && !Number.isNaN(new Date(v.publishedAt).getTime()))
      .sort((a, b) => new Date(a.publishedAt!).getTime() - new Date(b.publishedAt!).getTime());

    const byWeek = new Map<string, { label: string; uploads: number; avgViewsTotal: number; viewCount: number }>();
    for (const v of dated) {
      const d = new Date(v.publishedAt!);
      // Start of week (Monday)
      const day = d.getUTCDay();
      const diff = d.getUTCDate() - day + (day === 0 ? -6 : 1);
      const weekStart = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), diff));
      const key = weekStart.toISOString().slice(0, 10);
      const label = formatDateShort(key);
      const entry = byWeek.get(key) || { label, uploads: 0, avgViewsTotal: 0, viewCount: 0 };
      entry.uploads += 1;
      if (isValidNumber(v.views)) {
        entry.avgViewsTotal += v.views;
        entry.viewCount += 1;
      }
      byWeek.set(key, entry);
    }

    return Array.from(byWeek.values()).map((e) => ({
      week: e.label,
      uploads: e.uploads,
      avgViews: e.viewCount > 0 ? Math.round(e.avgViewsTotal / e.viewCount) : 0,
    }));
  }, [videos]);

  // 6. Engagement rate comparison
  const engagementData = useMemo(
    () =>
      videos
        .filter((v) => isValidNumber(v.engagementRate))
        .map((v) => ({
          name: `#${v.serialNumber}`,
          fullTitle: v.title,
          engagementRate: Number((v.engagementRate as number).toFixed(2)),
        })),
    [videos]
  );

  // 7. Long-form vs Shorts performance (computed from full channel dataset so comparison always shows context)
  const formatComparisonData = useMemo(() => {
    const summary = computeKPISummary(allChannelVideos, 'all');
    return (['Long-form', 'Short', 'Livestream'] as const)
      .filter((fmt) => summary.byFormat[fmt].videoCount > 0)
      .map((fmt) => ({
        format: fmt === 'Short' ? 'Shorts' : fmt,
        avgViews: Math.round(summary.byFormat[fmt].averageViews ?? 0),
        medianViews: Math.round(summary.byFormat[fmt].medianViews ?? 0),
        videos: summary.byFormat[fmt].videoCount,
      }));
  }, [allChannelVideos]);

  // 8. Video duration vs views (Scatter)
  const durationVsViewsData = useMemo(
    () =>
      videos
        .filter((v) => isValidNumber(v.durationSeconds) && isValidNumber(v.views))
        .map((v) => ({
          durationMin: Number(((v.durationSeconds as number) / 60).toFixed(2)),
          views: v.views as number,
          title: v.title,
          durationFormatted: formatDuration(v.durationSeconds),
          format: v.format,
        })),
    [videos]
  );

  // 9. Content performance trend (chronological oldest -> newest)
  const performanceTrendData = useMemo(
    () =>
      [...videos]
        .reverse()
        .map((v) => ({
          name: v.publishedAt ? formatDateShort(v.publishedAt) : `#${v.serialNumber}`,
          fullTitle: v.title,
          views: v.views ?? null,
          performanceScore:
            v.performanceScore !== null ? Number(v.performanceScore.toFixed(1)) : null,
        })),
    [videos]
  );

  // 10. Top five performing videos
  const topFiveData = useMemo(
    () =>
      [...videos]
        .filter((v) => isValidNumber(v.views))
        .sort((a, b) => (b.views ?? 0) - (a.views ?? 0))
        .slice(0, 5)
        .map((v) => ({
          name: truncateLabel(v.title, 26),
          fullTitle: v.title,
          views: v.views as number,
          score: v.performanceScore !== null ? `${v.performanceScore.toFixed(0)}%` : 'N/A',
        })),
    [videos]
  );

  if (videos.length === 0) {
    return (
      <div className="p-8 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] text-center text-sm text-zinc-500 dark:text-zinc-400">
        No videos match the active filter to render visual analytics.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Chart 1: Video-wise view comparison */}
      <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
        <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100">
          Video-Wise View Comparison
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 mb-4">
          Ordered newest (#1) to oldest across active filter ({videos.length} videos)
        </p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={viewsData} margin={{ top: 6, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 11 }} />
              <YAxis
                tick={{ fill: axisColor, fontSize: 11 }}
                tickFormatter={(v) => formatCompactNumber(v)}
                width={52}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val: unknown) => [formatCompactNumber(Number(val)), 'Views']}
                labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTitle || ''}
              />
              <Bar dataKey="views" fill="#FF7300" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 2: Likes and comments comparison */}
      <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
        <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100">
          Likes & Comments Comparison
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 mb-4">
          Publicly available interactions per video ({likesCommentsData.length} videos with counts)
        </p>
        {likesCommentsData.length > 0 ? (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={likesCommentsData} margin={{ top: 6, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 11 }} />
                <YAxis
                  tick={{ fill: axisColor, fontSize: 11 }}
                  tickFormatter={(v) => formatCompactNumber(v)}
                  width={52}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTitle || ''}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="likes" name="Likes" fill="#FF7300" radius={[3, 3, 0, 0]} />
                <Bar dataKey="comments" name="Comments" fill="#4A080B" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-64 flex items-center justify-center text-xs text-zinc-500 dark:text-zinc-400">
            Like and comment counts are unavailable for the currently filtered videos.
          </div>
        )}
      </div>

      {/* Chart 3: Content category distribution */}
      <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
        <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100">
          Content Category Distribution
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 mb-4">
          Share of uploads by app-estimated category (multi-label counts)
        </p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={categoryDistributionData}
                dataKey="count"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={52}
                outerRadius={88}
                paddingAngle={2}
              >
                {categoryDistributionData.map((entry, idx) => (
                  <Cell key={entry.fullName} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val: unknown, _name: unknown, item: { payload?: { fullName?: string; percent?: number } }) => [
                  `${val} videos (${item?.payload?.percent ?? 0}%)`,
                  item?.payload?.fullName || 'Category',
                ]}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 4: Average views by category */}
      <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
        <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100">
          Average Views by Category
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 mb-4">
          Top categories ranked by average views (hover for sample size)
        </p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={avgViewsByCategoryData}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
              <XAxis
                type="number"
                tick={{ fill: axisColor, fontSize: 11 }}
                tickFormatter={(v) => formatCompactNumber(v)}
              />
              <YAxis
                type="category"
                dataKey="name"
                tick={{ fill: axisColor, fontSize: 11 }}
                width={118}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val: unknown, _name: unknown, item: { payload?: { sampleSize?: number } }) => [
                  `${formatCompactNumber(Number(val))} (n=${item?.payload?.sampleSize ?? 0})`,
                  'Avg Views',
                ]}
              />
              <Bar dataKey="avgViews" fill="#4A080B" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 5: Upload frequency timeline */}
      <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
        <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100">
          Upload Frequency Timeline
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 mb-4">
          Weekly upload volume grouped by publication week
        </p>
        {timelineData.length > 0 ? (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineData} margin={{ top: 6, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="week" tick={{ fill: axisColor, fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 11 }} width={36} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="uploads"
                  name="Uploads"
                  stroke="#FF7300"
                  fill="#FF7300"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-64 flex items-center justify-center text-xs text-zinc-500 dark:text-zinc-400">
            Publication dates unavailable for timeline charting.
          </div>
        )}
      </div>

      {/* Chart 6: Engagement rate comparison */}
      <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
        <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100">
          Engagement Rate Comparison (%)
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 mb-4">
          ((Likes + Comments) ÷ Views) × 100 · Only videos with all metrics available
        </p>
        {engagementData.length > 0 ? (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={engagementData} margin={{ top: 6, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 11 }} />
                <YAxis
                  tick={{ fill: axisColor, fontSize: 11 }}
                  tickFormatter={(v) => `${v}%`}
                  width={44}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val: unknown) => [`${val}%`, 'Engagement Rate']}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTitle || ''}
                />
                <Bar dataKey="engagementRate" fill="#D97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-64 flex items-center justify-center text-xs text-zinc-500 dark:text-zinc-400">
            Requires available views (&gt;0), likes, and comments to calculate engagement rate.
          </div>
        )}
      </div>

      {/* Chart 7: Long-form vs Shorts performance */}
      <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
        <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100">
          Long-Form vs Shorts vs Livestreams
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 mb-4">
          Average and median views separated by content format
        </p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={formatComparisonData} margin={{ top: 6, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis dataKey="format" tick={{ fill: axisColor, fontSize: 12 }} />
              <YAxis
                tick={{ fill: axisColor, fontSize: 11 }}
                tickFormatter={(v) => formatCompactNumber(v)}
                width={52}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val: unknown, name: unknown) => [formatCompactNumber(Number(val)), String(name)]}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="avgViews" name="Average Views" fill="#FF7300" radius={[4, 4, 0, 0]} />
              <Bar dataKey="medianViews" name="Median Views" fill="#4A080B" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 8: Video duration vs views */}
      <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
        <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100">
          Video Duration vs Views
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 mb-4">
          Runtime (minutes) plotted against view counts
        </p>
        {durationVsViewsData.length > 0 ? (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 8, right: 16, left: 0, bottom: 6 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  type="number"
                  dataKey="durationMin"
                  name="Duration"
                  unit="m"
                  tick={{ fill: axisColor, fontSize: 11 }}
                />
                <YAxis
                  type="number"
                  dataKey="views"
                  name="Views"
                  tick={{ fill: axisColor, fontSize: 11 }}
                  tickFormatter={(v) => formatCompactNumber(v)}
                  width={52}
                />
                <ZAxis range={[50, 120]} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ strokeDasharray: '3 3' }}
                  formatter={(val: unknown, name: unknown) =>
                    name === 'Views'
                      ? [formatCompactNumber(Number(val)), 'Views']
                      : [`${val} min`, 'Duration']
                  }
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.title || ''}
                />
                <Scatter name="Videos" data={durationVsViewsData} fill="#FF7300" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-64 flex items-center justify-center text-xs text-zinc-500 dark:text-zinc-400">
            Duration and view data required for scatter analysis.
          </div>
        )}
      </div>

      {/* Chart 9: Content performance trend */}
      <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
        <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100">
          Content Performance Trend
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 mb-4">
          Chronological Performance Score (%) trajectory from oldest to newest
        </p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={performanceTrendData} margin={{ top: 6, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 10 }} />
              <YAxis
                tick={{ fill: axisColor, fontSize: 11 }}
                tickFormatter={(v) => `${v}%`}
                width={46}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val: unknown) => [`${val}%`, 'Performance Score']}
                labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTitle || ''}
              />
              <Line
                type="monotone"
                dataKey="performanceScore"
                stroke="#FF7300"
                strokeWidth={2}
                dot={{ r: 3.5, fill: '#4A080B' }}
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 10: Top five performing videos */}
      <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
        <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100">
          Top Five Performing Videos
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 mb-4">
          Highest-viewed completed uploads in the active selection
        </p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={topFiveData}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
              <XAxis
                type="number"
                tick={{ fill: axisColor, fontSize: 11 }}
                tickFormatter={(v) => formatCompactNumber(v)}
              />
              <YAxis
                type="category"
                dataKey="name"
                tick={{ fill: axisColor, fontSize: 11 }}
                width={142}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val: unknown, _n: unknown, item: { payload?: { score?: string } }) => [
                  `${formatCompactNumber(Number(val))} (Score: ${item?.payload?.score ?? 'N/A'})`,
                  'Views',
                ]}
              />
              <Bar dataKey="views" fill="#FF7300" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
