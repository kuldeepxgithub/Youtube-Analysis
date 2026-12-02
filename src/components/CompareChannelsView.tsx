import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Download, Plus, Trash2, Upload } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ChannelReport } from '../types/analytics';
import {
  buildExportFilename,
  generateCompetitorComparisonCsv,
  triggerCsvDownload,
} from '../lib/csvUtils';
import { formatCompactNumber, formatPercent } from '../lib/metrics';
import { MAX_COMPARISON_CHANNELS } from '../lib/storage';

interface CompareChannelsViewProps {
  comparisonReports: ChannelReport[];
  savedReports: ChannelReport[];
  onAddToComparison: (reportId: string) => void;
  onRemoveFromComparison: (reportId: string) => void;
  onLoadReport: (report: ChannelReport) => void;
  onOpenManualImport: () => void;
  theme: 'light' | 'dark';
}

type CompSortKey =
  | 'name'
  | 'subscribers'
  | 'niche'
  | 'avgViews'
  | 'medianViews'
  | 'avgLikes'
  | 'avgComments'
  | 'engagementRate'
  | 'uploadFreq'
  | 'bestCategory'
  | 'dominantFormat';

export const CompareChannelsView: React.FC<CompareChannelsViewProps> = ({
  comparisonReports,
  savedReports,
  onAddToComparison,
  onRemoveFromComparison,
  onLoadReport,
  onOpenManualImport,
  theme,
}) => {
  const [sortKey, setSortKey] = useState<CompSortKey>('medianViews');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedToAdd, setSelectedToAdd] = useState('');

  const availableToAdd = useMemo(() => {
    const activeIds = new Set(comparisonReports.map((r) => r.id));
    return savedReports.filter((r) => !activeIds.has(r.id));
  }, [comparisonReports, savedReports]);

  const sortedReports = useMemo(() => {
    const copy = [...comparisonReports];
    const dir = sortDir === 'asc' ? 1 : -1;

    const getVal = (r: ChannelReport): string | number | null => {
      switch (sortKey) {
        case 'name':
          return r.channel.name;
        case 'subscribers':
          return r.channel.subscriberCount;
        case 'niche':
          return r.niche.primaryNiche;
        case 'avgViews':
          return r.kpis.averageViews;
        case 'medianViews':
          return r.kpis.medianViews;
        case 'avgLikes':
          return r.kpis.averageLikes;
        case 'avgComments':
          return r.kpis.averageComments;
        case 'engagementRate':
          return r.kpis.averageEngagementRate;
        case 'uploadFreq':
          return r.kpis.uploadFrequencyPerWeek;
        case 'bestCategory':
          return r.categoryInsights.highestPerforming?.category ?? null;
        case 'dominantFormat':
          return r.niche.dominantFormat;
      }
    };

    copy.sort((a, b) => {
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
  }, [comparisonReports, sortKey, sortDir]);

  const handleSort = (key: CompSortKey) => {
    if (sortKey === key) {
      setSortDir((p) => (p === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' || key === 'niche' ? 'asc' : 'desc');
    }
  };

  const handleExportComparison = () => {
    if (comparisonReports.length === 0) return;
    const csv = generateCompetitorComparisonCsv(sortedReports);
    triggerCsvDownload(csv, buildExportFilename('comparison', 'channels'));
  };

  const chartData = useMemo(
    () =>
      sortedReports.map((r) => ({
        name: r.channel.name.length > 18 ? `${r.channel.name.slice(0, 17)}…` : r.channel.name,
        avgViews: Math.round(r.kpis.averageViews ?? 0),
        medianViews: Math.round(r.kpis.medianViews ?? 0),
      })),
    [sortedReports]
  );

  const isDark = theme === 'dark';

  const renderHeader = (key: CompSortKey, label: string, alignRight = false) => (
    <th
      className={`py-3 px-3 font-medium whitespace-nowrap ${
        alignRight ? 'text-right' : 'text-left'
      }`}
    >
      <button
        type="button"
        onClick={() => handleSort(key)}
        className={`inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer ${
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
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-xl text-zinc-900 dark:text-zinc-100">
            Multiple Competitor Comparison ({comparisonReports.length}/{MAX_COMPARISON_CHANNELS})
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Compare up to {MAX_COMPARISON_CHANNELS} analyzed channels side-by-side and sort by any metric.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {availableToAdd.length > 0 && comparisonReports.length < MAX_COMPARISON_CHANNELS && (
            <div className="flex items-center gap-2">
              <label htmlFor="add-competitor-select" className="sr-only">
                Select saved channel to add to comparison
              </label>
              <select
                id="add-competitor-select"
                value={selectedToAdd}
                onChange={(e) => setSelectedToAdd(e.target.value)}
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#13161C] text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-[#FF7300]"
              >
                <option value="">Add saved report…</option>
                {availableToAdd.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.channel.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!selectedToAdd}
                onClick={() => {
                  if (selectedToAdd) {
                    onAddToComparison(selectedToAdd);
                    setSelectedToAdd('');
                  }
                }}
                className="inline-flex items-center gap-1 h-9 px-3 rounded-lg bg-[#FF7300] hover:bg-[#E56700] text-white text-xs font-medium disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenManualImport}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#13161C] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import Competitor</span>
          </button>

          <button
            type="button"
            onClick={handleExportComparison}
            disabled={comparisonReports.length === 0}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#4A080B] hover:bg-[#610D11] text-white text-xs font-medium disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Comparison CSV</span>
          </button>
        </div>
      </div>

      {comparisonReports.length === 0 ? (
        <div className="p-10 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] text-center space-y-3">
          <p className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
            No Competitors Added for Comparison Yet
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
            Analyze a YouTube channel or import CSV data, then click “Add to Comparison” from the Overview or Saved Reports tab to benchmark up to 10 channels together.
          </p>
        </div>
      ) : (
        <>
          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-[#181C24] text-zinc-500 dark:text-zinc-400">
                    {renderHeader('name', 'Channel Name')}
                    {renderHeader('subscribers', 'Subscribers', true)}
                    {renderHeader('niche', 'Primary Niche')}
                    {renderHeader('avgViews', 'Avg Views', true)}
                    {renderHeader('medianViews', 'Median Views', true)}
                    {renderHeader('avgLikes', 'Avg Likes', true)}
                    {renderHeader('avgComments', 'Avg Comments', true)}
                    {renderHeader('engagementRate', 'Engagement', true)}
                    {renderHeader('uploadFreq', 'Uploads / Wk', true)}
                    {renderHeader('bestCategory', 'Best Category')}
                    {renderHeader('dominantFormat', 'Dominant Format')}
                    <th className="py-3 px-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {sortedReports.map((r) => (
                    <tr
                      key={r.id}
                      className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="py-3 px-3 font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onLoadReport(r)}
                          className="hover:text-[#FF7300] text-left cursor-pointer"
                        >
                          {r.channel.name}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                        {r.channel.subscriberCount !== null
                          ? formatCompactNumber(r.channel.subscriberCount)
                          : r.channel.subscriberText || 'N/A'}
                      </td>
                      <td className="py-3 px-3 text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {r.niche.primaryNiche}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-zinc-900 dark:text-zinc-100">
                        {formatCompactNumber(r.kpis.averageViews)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#FF7300]">
                        {formatCompactNumber(r.kpis.medianViews)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                        {formatCompactNumber(r.kpis.averageLikes)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                        {formatCompactNumber(r.kpis.averageComments)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                        {formatPercent(r.kpis.averageEngagementRate)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                        {r.kpis.uploadFrequencyPerWeek !== null
                          ? r.kpis.uploadFrequencyPerWeek.toFixed(1)
                          : 'N/A'}
                      </td>
                      <td className="py-3 px-3 text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {r.categoryInsights.highestPerforming?.category || 'N/A'}
                      </td>
                      <td className="py-3 px-3 text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {r.niche.dominantFormat}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => onRemoveFromComparison(r.id)}
                          aria-label={`Remove ${r.channel.name} from comparison`}
                          className="p-1.5 rounded-md text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {sortedReports.length >= 2 && (
            <section className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
              <h2 className="font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100 mb-4">
                Average vs Median Views Benchmark
              </h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={isDark ? '#27272A' : '#E4E4E7'}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: isDark ? '#A1A1AA' : '#52525B', fontSize: 11 }}
                    />
                    <YAxis
                      tick={{ fill: isDark ? '#A1A1AA' : '#52525B', fontSize: 11 }}
                      tickFormatter={(v) => formatCompactNumber(v)}
                      width={52}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isDark ? '#181C24' : '#FFFFFF',
                        borderColor: isDark ? '#3F3F46' : '#E4E4E7',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                      formatter={(val: unknown, name: unknown) => [
                        formatCompactNumber(Number(val)),
                        String(name),
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="avgViews" name="Average Views" fill="#FF7300" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="medianViews" name="Median Views" fill="#4A080B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
