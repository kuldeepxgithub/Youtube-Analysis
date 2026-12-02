import React, { useState } from 'react';
import { Check, Download, FileSpreadsheet } from 'lucide-react';
import type { ChannelReport } from '../types/analytics';
import {
  buildExportFilename,
  generateBlankImportTemplateCsv,
  generateCategoryAnalysisCsv,
  generateChannelOverviewCsv,
  generateCompetitorComparisonCsv,
  generateCompleteReportCsv,
  generateContentOpportunitiesCsv,
  generateKeywordHeatmapCsv,
  generateLatestVideosCsv,
  triggerCsvDownload,
} from '../lib/csvUtils';

interface CsvExportViewProps {
  report: ChannelReport | null;
  comparisonReports: ChannelReport[];
}

export const CsvExportView: React.FC<CsvExportViewProps> = ({
  report,
  comparisonReports,
}) => {
  const [downloadedId, setDownloadedId] = useState<string | null>(null);

  const runDownload = (id: string, csv: string, filename: string) => {
    triggerCsvDownload(csv, filename);
    setDownloadedId(id);
    setTimeout(() => setDownloadedId(null), 1800);
  };

  const exports = [
    {
      id: 'videos',
      title: 'Export Latest 20 Videos CSV',
      description:
        'All 17 analyzed columns including raw views, likes, comments, engagement rate, views/day, performance score, and local category estimates.',
      disabled: !report,
      onClick: () => {
        if (!report) return;
        runDownload(
          'videos',
          generateLatestVideosCsv(report),
          buildExportFilename(report.channel.name, 'latest_videos')
        );
      },
    },
    {
      id: 'overview',
      title: 'Export Channel Overview CSV',
      description:
        'Channel profile details, actual public metrics, calculated KPIs, upload cadence, and app-generated niche classification.',
      disabled: !report,
      onClick: () => {
        if (!report) return;
        runDownload(
          'overview',
          generateChannelOverviewCsv(report),
          buildExportFilename(report.channel.name, 'overview')
        );
      },
    },
    {
      id: 'categories',
      title: 'Export Content Category Analysis CSV',
      description:
        'Category performance table with sample sizes, average and median views, engagement rate, and top video per category.',
      disabled: !report,
      onClick: () => {
        if (!report) return;
        runDownload(
          'categories',
          generateCategoryAnalysisCsv(report),
          buildExportFilename(report.channel.name, 'categories')
        );
      },
    },
    {
      id: 'heatmap',
      title: 'Export Keyword Performance Heatmap CSV',
      description:
        'Extracted single terms and phrases from the last 20 titles weighted against Performance Score, lift vs baseline, and average views.',
      disabled: !report,
      onClick: () => {
        if (!report) return;
        runDownload(
          'heatmap',
          generateKeywordHeatmapCsv(report),
          buildExportFilename(report.channel.name, 'keyword_heatmap')
        );
      },
    },
    {
      id: 'opportunities',
      title: 'Export Content Opportunities CSV',
      description:
        'Underserved high-performing categories, content gaps, video series concepts, and 10 pattern-derived suggested video titles.',
      disabled: !report,
      onClick: () => {
        if (!report) return;
        runDownload(
          'opportunities',
          generateContentOpportunitiesCsv(report),
          buildExportFilename(report.channel.name, 'opportunities')
        );
      },
    },
    {
      id: 'comparison',
      title: 'Export Competitor Comparison CSV',
      description: `Side-by-side multi-competitor benchmark table (${comparisonReports.length} channel${comparisonReports.length === 1 ? '' : 's'} currently in comparison).`,
      disabled: comparisonReports.length === 0,
      onClick: () => {
        if (comparisonReports.length === 0) return;
        runDownload(
          'comparison',
          generateCompetitorComparisonCsv(comparisonReports),
          buildExportFilename('competitors', 'comparison')
        );
      },
    },
    {
      id: 'complete',
      title: 'Export Complete Report CSV',
      description:
        'Combined multi-section spreadsheet containing Channel Overview, Latest Videos, Content Categories, Keyword Heatmap, and Content Opportunities.',
      disabled: !report,
      primary: true,
      onClick: () => {
        if (!report) return;
        runDownload(
          'complete',
          generateCompleteReportCsv(report),
          buildExportFilename(report.channel.name)
        );
      },
    },
    {
      id: 'template',
      title: 'Download Blank Manual Import Template CSV',
      description:
        'Clean header template for importing public video records manually when automated channel retrieval is unavailable.',
      disabled: false,
      onClick: () => {
        runDownload(
          'template',
          generateBlankImportTemplateCsv(),
          'yt_competitor_import_template.csv'
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-xl text-zinc-900 dark:text-zinc-100">
          CSV Export Center
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
          Generated directly in your browser · UTF-8 with BOM for Excel & Google Sheets · Preserves Hindi/Hinglish text, exports raw numbers without abbreviations, and neutralizes spreadsheet formula injection.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {exports.map((item) => {
          const isDone = downloadedId === item.id;
          return (
            <div
              key={item.id}
              className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <FileSpreadsheet className="w-5 h-5 text-[#FF7300] shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                    {item.title}
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <span className="font-mono text-[11px] text-zinc-400 dark:text-zinc-500 truncate">
                  {item.id === 'template'
                    ? 'yt_competitor_import_template.csv'
                    : report
                      ? buildExportFilename(
                          item.id === 'comparison' ? 'competitors' : report.channel.name,
                          item.id === 'complete' ? undefined : item.id
                        )
                      : 'Analyze a channel to export'}
                </span>

                <button
                  type="button"
                  onClick={item.onClick}
                  disabled={item.disabled}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-40 ${
                    item.primary
                      ? 'bg-[#FF7300] hover:bg-[#E56700] text-white'
                      : 'bg-[#4A080B] hover:bg-[#610D11] text-white'
                  }`}
                >
                  {isDone ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Downloaded</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" />
                      <span>Download CSV</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
