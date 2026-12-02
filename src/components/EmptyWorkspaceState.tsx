import React from 'react';
import { Bookmark, Download, Upload } from 'lucide-react';
import {
  generateBlankImportTemplateCsv,
  triggerCsvDownload,
} from '../lib/csvUtils';

interface EmptyWorkspaceStateProps {
  onOpenManualImport: () => void;
  onOpenSavedReports: () => void;
  savedCount: number;
}

export const EmptyWorkspaceState: React.FC<EmptyWorkspaceStateProps> = ({
  onOpenManualImport,
  onOpenSavedReports,
  savedCount,
}) => {
  const handleDownloadTemplate = () => {
    triggerCsvDownload(
      generateBlankImportTemplateCsv(),
      'yt_competitor_import_template.csv'
    );
  };

  return (
    <div className="max-w-4xl mx-auto py-10 space-y-8">
      <div className="space-y-3">
        <h1 className="font-display font-bold text-3xl text-zinc-900 dark:text-zinc-100 tracking-tight text-balance">
          YouTube Competitor Research & Strategy Intelligence
        </h1>
        <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-2xl">
          Paste any public YouTube channel URL in the top bar and select{' '}
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">Analyze Channel</span>{' '}
          to examine its latest 20 completed uploads, performance-weighted title keyword heatmap, category breakdown, and content strategy — all computed locally with zero API keys.
        </p>
      </div>

      {/* Supported URL Formats & Manual Fallback */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C]">
          <h2 className="font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100">
            Supported YouTube Channel URL Formats
          </h2>
          <ul className="mt-3 space-y-2 text-xs font-mono text-zinc-600 dark:text-zinc-300">
            <li>youtube.com/@channelname</li>
            <li>youtube.com/channel/UC...</li>
            <li>youtube.com/c/channelname</li>
            <li>youtube.com/user/channelname</li>
            <li>youtube.com/@channelname/videos or /shorts</li>
          </ul>
          <p className="mt-4 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            Retrieves public channel metadata and official Atom RSS feeds without bypassing access restrictions. Upcoming premieres and active livestreams are automatically excluded from completed-upload metrics.
          </p>
        </section>

        <section className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] flex flex-col justify-between gap-4">
          <div>
            <h2 className="font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100">
              Manual CSV / Paste Import Fallback
            </h2>
            <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Have exported channel data or encountering network restrictions? Import a UTF-8 CSV file (including Hindi/Hinglish titles) or paste rows directly to run every calculation, chart, keyword heatmap, and Workspace export locally.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={onOpenManualImport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF7300] hover:bg-[#E56700] text-white text-xs font-semibold cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import CSV / Paste Data</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Blank CSV Template</span>
            </button>

            {savedCount > 0 && (
              <button
                type="button"
                onClick={onOpenSavedReports}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Saved Reports ({savedCount})</span>
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Transparency & Accuracy Commitments */}
      <section className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#161920] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div>
          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
            Zero Fabricated Statistics
          </div>
          <p className="text-zinc-500 dark:text-zinc-400 mt-1">
            Unavailable likes, disabled comments, or hidden subscriber counts are displayed as N/A and never substituted with zero.
          </p>
        </div>
        <div>
          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
            Transparent Local Classification
          </div>
          <p className="text-zinc-500 dark:text-zinc-400 mt-1">
            Niche, education taxonomy (CBSE, Bihar Board, JEE/NEET), and keyword heatmaps are computed locally and labeled as app estimates.
          </p>
        </div>
        <div>
          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
            Private Analytics Disclosure
          </div>
          <p className="text-zinc-500 dark:text-zinc-400 mt-1">
            Private YouTube Studio metrics (CTR, impressions, retention, watch time, demographics, revenue) are never accessible or guessed.
          </p>
        </div>
      </section>
    </div>
  );
};
