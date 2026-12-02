import React, { useState } from 'react';
import { AlertCircle, Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import {
  generateBlankImportTemplateCsv,
  parseManualImport,
  triggerCsvDownload,
} from '../lib/csvUtils';
import type { RawChannelData } from '../types/analytics';

interface ManualImportModalProps {
  open: boolean;
  onClose: () => void;
  onImportComplete: (rawData: RawChannelData) => void;
  initialChannelUrl?: string;
}

export const ManualImportModal: React.FC<ManualImportModalProps> = ({
  open,
  onClose,
  onImportComplete,
  initialChannelUrl = '',
}) => {
  const [channelName, setChannelName] = useState('');
  const [channelUrl, setChannelUrl] = useState(initialChannelUrl);
  const [handle, setHandle] = useState('');
  const [subscriberCount, setSubscriberCount] = useState('');
  const [totalViews, setTotalViews] = useState('');
  const [totalVideos, setTotalVideos] = useState('');
  const [createdDate, setCreatedDate] = useState('');
  const [description, setDescription] = useState('');
  const [csvText, setCsvText] = useState('');
  const [sourceType, setSourceType] = useState<'manual-csv' | 'manual-paste'>('manual-paste');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleDownloadTemplate = () => {
    const csv = generateBlankImportTemplateCsv();
    triggerCsvDownload(csv, 'yt_competitor_import_template.csv');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setCsvText(content);
      setUploadedFileName(file.name);
      setSourceType('manual-csv');
      if (!channelName.trim()) {
        const base = file.name.replace(/\.csv$/i, '').replace(/[_-]+/g, ' ').trim();
        if (base && !base.toLowerCase().includes('template')) {
          setChannelName(base);
        }
      }
    };
    reader.onerror = () => {
      setError('Could not read the selected file. Please verify it is a valid UTF-8 CSV file.');
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = parseManualImport({
      channelName,
      channelUrl,
      handle,
      subscriberCount,
      totalViews,
      totalVideos,
      createdDate,
      description,
      csvText,
      source: sourceType,
    });

    if (!parsed.ok || !parsed.data) {
      setError(parsed.error || 'Unable to parse imported data.');
      return;
    }

    onImportComplete(parsed.data);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-import-title"
    >
      <div className="bg-white dark:bg-[#13161C] border border-zinc-200 dark:border-zinc-800 rounded-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <h2
              id="manual-import-title"
              className="font-display font-semibold text-lg text-zinc-900 dark:text-zinc-100"
            >
              Manual Data Import (CSV or Pasted Table)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Import real public channel data to run the complete local analytics, classification, heatmap, and CSV export workflow.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close manual import dialog"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Template download + file upload bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#181C24]">
            <div className="flex items-start gap-3">
              <FileSpreadsheet className="w-5 h-5 text-[#FF7300] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  CSV Template & File Upload
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Expected headers: title, url, published_date, duration, format, views, likes, comments, description. Leave unavailable metrics blank or N/A.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#13161C] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Blank CSV Template</span>
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#4A080B] hover:bg-[#610D11] text-white text-xs font-medium whitespace-nowrap cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload CSV</span>
                <input
                  type="file"
                  accept=".csv,text/csv,text/plain"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {uploadedFileName && (
            <p className="text-xs text-zinc-600 dark:text-zinc-300">
              Loaded file: <span className="font-mono font-medium">{uploadedFileName}</span>
            </p>
          )}

          {/* Channel metadata grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="import-channel-name"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
              >
                Channel Name *
              </label>
              <input
                id="import-channel-name"
                type="text"
                required
                value={channelName}
                onChange={(e) => setChannelName(e.target.value)}
                placeholder="e.g., Physics Wallah Foundation"
                className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#181C24] text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#FF7300]"
              />
            </div>

            <div>
              <label
                htmlFor="import-channel-url"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
              >
                Channel URL (optional)
              </label>
              <input
                id="import-channel-url"
                type="text"
                value={channelUrl}
                onChange={(e) => setChannelUrl(e.target.value)}
                placeholder="https://www.youtube.com/@channelname"
                className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#181C24] text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#FF7300]"
              />
            </div>

            <div>
              <label
                htmlFor="import-handle"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
              >
                Handle (optional)
              </label>
              <input
                id="import-handle"
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="@channelhandle"
                className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#181C24] text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#FF7300]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="import-subscribers"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
                >
                  Subscribers
                </label>
                <input
                  id="import-subscribers"
                  type="text"
                  value={subscriberCount}
                  onChange={(e) => setSubscriberCount(e.target.value)}
                  placeholder="e.g., 450000 or N/A"
                  className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#181C24] text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#FF7300]"
                />
              </div>
              <div>
                <label
                  htmlFor="import-total-views"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
                >
                  Total Channel Views
                </label>
                <input
                  id="import-total-views"
                  type="text"
                  value={totalViews}
                  onChange={(e) => setTotalViews(e.target.value)}
                  placeholder="Optional"
                  className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#181C24] text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#FF7300]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="import-total-videos"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
                >
                  Total Uploaded Videos
                </label>
                <input
                  id="import-total-videos"
                  type="text"
                  value={totalVideos}
                  onChange={(e) => setTotalVideos(e.target.value)}
                  placeholder="Optional"
                  className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#181C24] text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#FF7300]"
                />
              </div>
              <div>
                <label
                  htmlFor="import-created-date"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
                >
                  Channel Created Date
                </label>
                <input
                  id="import-created-date"
                  type="text"
                  value={createdDate}
                  onChange={(e) => setCreatedDate(e.target.value)}
                  placeholder="e.g., Mar 14, 2021"
                  className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#181C24] text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#FF7300]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="import-description"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
              >
                Channel Description (improves local niche classification)
              </label>
              <input
                id="import-description"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Paste channel About description (optional)"
                className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#181C24] text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#FF7300]"
              />
            </div>
          </div>

          {/* CSV / Tabular Data Textarea */}
          <div>
            <label
              htmlFor="import-csv-textarea"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
            >
              Video Rows (CSV or Tab-Separated, up to 20 latest completed uploads analyzed) *
            </label>
            <textarea
              id="import-csv-textarea"
              rows={8}
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                if (!uploadedFileName) setSourceType('manual-paste');
              }}
              placeholder={
                'title,url,published_date,duration,format,views,likes,comments,description\n"Class 10 CBSE Maths Chapter 1 One-Shot Revision",https://www.youtube.com/watch?v=dQw4w9WgXcQ,2026-11-28,48:15,Long-form,84200,5120,390,"Complete NCERT chapter revision"'
              }
              className="w-full p-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#181C24] font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#FF7300]"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 flex items-start gap-2 text-xs text-red-700 dark:text-red-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-sm font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#FF7300] hover:bg-[#E56700] text-white text-sm font-semibold cursor-pointer"
            >
              Run Local Analysis
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
