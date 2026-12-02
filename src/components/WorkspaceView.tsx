import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  HardDrive,
  LogOut,
  Mail,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import type { ChannelReport } from '../types/analytics';
import {
  buildGmailSummaryDraftText,
  deleteAppDriveFile,
  exportReportToGoogleDoc,
  exportReportToGoogleSheet,
  listAppDriveFiles,
  saveCompleteCsvToGoogleDrive,
  sendOrDraftGmailReport,
  type DriveFileSummary,
} from '../lib/googleWorkspace';

interface WorkspaceViewProps {
  report: ChannelReport | null;
  comparisonReports: ChannelReport[];
  user: User | null;
  isConnected: boolean;
  isSigningIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

interface PendingConfirmAction {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void>;
}

export const WorkspaceView: React.FC<WorkspaceViewProps> = ({
  report,
  comparisonReports,
  user,
  isConnected,
  isSigningIn,
  onSignIn,
  onSignOut,
}) => {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
    link?: string;
    linkLabel?: string;
  } | null>(null);

  const [createdDocUrl, setCreatedDocUrl] = useState<string | null>(null);
  const [createdSheetUrl, setCreatedSheetUrl] = useState<string | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveFileSummary[]>([]);
  const [loadingDrive, setLoadingDrive] = useState(false);

  // Gmail compose state
  const [emailTo, setEmailTo] = useState(user?.email || '');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');

  // Mandatory explicit confirmation modal for mutating/destructive operations
  const [confirmAction, setConfirmAction] = useState<PendingConfirmAction | null>(null);

  useEffect(() => {
    if (user?.email && !emailTo) {
      setEmailTo(user.email);
    }
  }, [user, emailTo]);

  useEffect(() => {
    if (report) {
      const draft = buildGmailSummaryDraftText(
        report,
        createdDocUrl || undefined,
        createdSheetUrl || undefined
      );
      setEmailSubject(draft.subject);
      setEmailBody(draft.body);
    }
  }, [report, createdDocUrl, createdSheetUrl]);

  const handleLoadDriveFiles = async () => {
    if (!isConnected) return;
    setLoadingDrive(true);
    setStatusMessage(null);
    try {
      const files = await listAppDriveFiles();
      setDriveFiles(files);
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load Google Drive files.',
      });
    } finally {
      setLoadingDrive(false);
    }
  };

  useEffect(() => {
    if (isConnected) {
      handleLoadDriveFiles();
    } else {
      setDriveFiles([]);
    }
  }, [isConnected]);

  const handleExportDoc = async () => {
    if (!report) return;
    setBusyAction('doc');
    setStatusMessage(null);
    try {
      const res = await exportReportToGoogleDoc(report);
      setCreatedDocUrl(res.url);
      setStatusMessage({
        type: 'success',
        text: `Created Google Doc "${res.title}".`,
        link: res.url,
        linkLabel: 'Open in Google Docs',
      });
      handleLoadDriveFiles();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to create Google Doc.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportSheet = async () => {
    if (!report) return;
    setBusyAction('sheet');
    setStatusMessage(null);
    try {
      const res = await exportReportToGoogleSheet(report, comparisonReports);
      setCreatedSheetUrl(res.url);
      setStatusMessage({
        type: 'success',
        text: `Created multi-tab Google Sheet "${res.title}".`,
        link: res.url,
        linkLabel: 'Open in Google Sheets',
      });
      handleLoadDriveFiles();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to create Google Sheet.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveToDrive = async () => {
    if (!report) return;
    setBusyAction('drive');
    setStatusMessage(null);
    try {
      const file = await saveCompleteCsvToGoogleDrive(report);
      setStatusMessage({
        type: 'success',
        text: `Saved "${file.name}" to Google Drive.`,
        link: file.webViewLink,
        linkLabel: 'View in Google Drive',
      });
      handleLoadDriveFiles();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save CSV to Google Drive.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const requestDeleteDriveFile = (file: DriveFileSummary) => {
    setConfirmAction({
      title: 'Delete file from Google Drive?',
      description: `Are you sure you want to permanently delete "${file.name}" from your Google Drive? This action cannot be undone.`,
      confirmLabel: 'Delete File',
      destructive: true,
      onConfirm: async () => {
        setBusyAction(`delete-${file.id}`);
        setStatusMessage(null);
        try {
          await deleteAppDriveFile(file.id);
          setDriveFiles((prev) => prev.filter((f) => f.id !== file.id));
          setStatusMessage({
            type: 'success',
            text: `Deleted "${file.name}" from Google Drive.`,
          });
        } catch (err) {
          setStatusMessage({
            type: 'error',
            text: err instanceof Error ? err.message : 'Failed to delete file from Google Drive.',
          });
        } finally {
          setBusyAction(null);
        }
      },
    });
  };

  const requestSendGmail = (mode: 'send' | 'draft') => {
    if (!emailTo.trim()) {
      setStatusMessage({
        type: 'error',
        text: 'Please enter a valid recipient email address before continuing.',
      });
      return;
    }

    if (mode === 'draft') {
      // Creating a draft is non-destructive, execute directly with clear status feedback
      void (async () => {
        setBusyAction('gmail-draft');
        setStatusMessage(null);
        try {
          await sendOrDraftGmailReport({
            to: emailTo,
            subject: emailSubject,
            body: emailBody,
            mode: 'draft',
          });
          setStatusMessage({
            type: 'success',
            text: `Saved competitor summary draft to Gmail for ${emailTo}.`,
          });
        } catch (err) {
          setStatusMessage({
            type: 'error',
            text: err instanceof Error ? err.message : 'Failed to save Gmail draft.',
          });
        } finally {
          setBusyAction(null);
        }
      })();
      return;
    }

    // Sending email requires explicit user confirmation dialog
    setConfirmAction({
      title: 'Send report via Gmail?',
      description: `Send email "${emailSubject}" to ${emailTo} from your connected Gmail account?`,
      confirmLabel: 'Send Email',
      onConfirm: async () => {
        setBusyAction('gmail-send');
        setStatusMessage(null);
        try {
          await sendOrDraftGmailReport({
            to: emailTo,
            subject: emailSubject,
            body: emailBody,
            mode: 'send',
          });
          setStatusMessage({
            type: 'success',
            text: `Email sent via Gmail to ${emailTo}.`,
          });
        } catch (err) {
          setStatusMessage({
            type: 'error',
            text: err instanceof Error ? err.message : 'Failed to send email via Gmail.',
          });
        } finally {
          setBusyAction(null);
        }
      },
    });
  };

  return (
    <div className="space-y-8">
      {/* Header & Official Sign in with Google Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-xl text-zinc-900 dark:text-zinc-100">
            Google Workspace Integration
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Export competitor briefs to Google Docs, sync tables & keyword heatmaps to Google Sheets, store CSV reports in Google Drive, and share summaries via Gmail.
          </p>
        </div>

        <div className="shrink-0">
          {isConnected && user ? (
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {user.displayName || 'Connected Account'}
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {user.email}
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#13161C] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={isSigningIn}
              className="inline-flex items-center gap-3 h-10 px-4 rounded-lg border border-[#747775] bg-white hover:bg-zinc-50 text-[#1F1F1F] text-sm font-medium shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                className="w-4 h-4 shrink-0"
                aria-hidden="true"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              <span>{isSigningIn ? 'Signing in…' : 'Sign in with Google'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback alert */}
      {statusMessage && (
        <div
          role={statusMessage.type === 'error' ? 'alert' : 'status'}
          className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm ${
            statusMessage.type === 'error'
              ? 'border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-200'
              : 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {statusMessage.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          {statusMessage.link && (
            <a
              href={statusMessage.link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold underline shrink-0"
            >
              <span>{statusMessage.linkLabel || 'Open link'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      )}

      {/* 3 Primary Export Cards: Google Docs, Google Sheets, Google Drive */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Google Docs */}
        <section className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <FileText className="w-5 h-5 text-[#FF7300]" />
              <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
                Google Docs
              </h2>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-2 leading-relaxed">
              Generate a structured Competitor Strategy & Keyword Performance Brief directly in Google Docs with KPIs, top correlated terms, and 10 suggested titles.
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
            {createdDocUrl ? (
              <a
                href={createdDocUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#FF7300] hover:underline"
              >
                <span>Open Doc</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            ) : (
              <span className="text-[11px] text-zinc-400">
                {report ? report.channel.name : 'Analyze a channel first'}
              </span>
            )}
            <button
              type="button"
              onClick={handleExportDoc}
              disabled={!isConnected || !report || busyAction !== null}
              className="px-3.5 py-2 rounded-lg bg-[#FF7300] hover:bg-[#E56700] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              {busyAction === 'doc' ? 'Creating…' : 'Export to Docs'}
            </button>
          </div>
        </section>

        {/* Google Sheets */}
        <section className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="w-5 h-5 text-[#FF7300]" />
              <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
                Google Sheets
              </h2>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-2 leading-relaxed">
              Export a multi-tab spreadsheet containing Channel Overview, Latest 20 Videos, Keyword Heatmap, Content Categories, and Competitor Comparison.
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
            {createdSheetUrl ? (
              <a
                href={createdSheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#FF7300] hover:underline"
              >
                <span>Open Sheet</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            ) : (
              <span className="text-[11px] text-zinc-400">Raw numeric columns</span>
            )}
            <button
              type="button"
              onClick={handleExportSheet}
              disabled={!isConnected || !report || busyAction !== null}
              className="px-3.5 py-2 rounded-lg bg-[#4A080B] hover:bg-[#610D11] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              {busyAction === 'sheet' ? 'Exporting…' : 'Export to Sheets'}
            </button>
          </div>
        </section>

        {/* Google Drive */}
        <section className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <HardDrive className="w-5 h-5 text-[#FF7300]" />
              <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
                Google Drive
              </h2>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-2 leading-relaxed">
              Archive the UTF-8 BOM Complete Report CSV directly in your Google Drive and manage files created by YT Competitor Intelligence.
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
            <span className="text-[11px] text-zinc-400">
              {driveFiles.length} saved Drive file{driveFiles.length === 1 ? '' : 's'}
            </span>
            <button
              type="button"
              onClick={handleSaveToDrive}
              disabled={!isConnected || !report || busyAction !== null}
              className="px-3.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#181C24] hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-xs font-semibold disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              {busyAction === 'drive' ? 'Saving…' : 'Save CSV to Drive'}
            </button>
          </div>
        </section>
      </div>

      {/* Gmail Report Composer + Google Drive App Files List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Gmail Composer */}
        <section className="lg:col-span-7 p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] space-y-4">
          <div className="flex items-center gap-2.5">
            <Mail className="w-5 h-5 text-[#FF7300]" />
            <div>
              <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
                Gmail — Share Competitor Summary
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Save as a Gmail draft or send directly (sending always prompts for confirmation).
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="gmail-to"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
              >
                Recipient Email
              </label>
              <input
                id="gmail-to"
                type="email"
                value={emailTo}
                onChange={(e) => setEmailTo(e.target.value)}
                placeholder="colleague@example.com"
                disabled={!isConnected}
                className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#181C24] text-sm text-zinc-900 dark:text-zinc-100 disabled:opacity-50 focus:outline-none focus:border-[#FF7300]"
              />
            </div>

            <div>
              <label
                htmlFor="gmail-subject"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
              >
                Subject
              </label>
              <input
                id="gmail-subject"
                type="text"
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                placeholder="YT Competitor Intelligence Report"
                disabled={!isConnected}
                className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#181C24] text-sm text-zinc-900 dark:text-zinc-100 disabled:opacity-50 focus:outline-none focus:border-[#FF7300]"
              />
            </div>

            <div>
              <label
                htmlFor="gmail-body"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
              >
                Email Body
              </label>
              <textarea
                id="gmail-body"
                rows={7}
                value={emailBody}
                onChange={(e) => setEmailBody(e.target.value)}
                placeholder="Analyze a channel to pre-populate the executive report summary…"
                disabled={!isConnected}
                className="w-full p-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#181C24] text-xs font-mono text-zinc-800 dark:text-zinc-200 disabled:opacity-50 focus:outline-none focus:border-[#FF7300]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => requestSendGmail('draft')}
              disabled={!isConnected || !emailBody.trim() || busyAction !== null}
              className="px-3.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
            >
              {busyAction === 'gmail-draft' ? 'Saving Draft…' : 'Save Gmail Draft'}
            </button>
            <button
              type="button"
              onClick={() => requestSendGmail('send')}
              disabled={!isConnected || !emailBody.trim() || busyAction !== null}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF7300] hover:bg-[#E56700] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{busyAction === 'gmail-send' ? 'Sending…' : 'Send via Gmail'}</span>
            </button>
          </div>
        </section>

        {/* Google Drive Files Created by This App */}
        <section className="lg:col-span-5 p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-[#FF7300]" />
                <h2 className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100">
                  Your Drive Exports
                </h2>
              </div>
              <button
                type="button"
                onClick={handleLoadDriveFiles}
                disabled={!isConnected || loadingDrive}
                aria-label="Refresh Google Drive files"
                className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingDrive ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {!isConnected ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Sign in with Google above to view and manage competitor reports saved to Google Drive, Docs, and Sheets.
              </p>
            ) : driveFiles.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                No files created by YT Competitor Intelligence in Drive yet. Export a Google Doc, Sheet, or CSV to see it here.
              </p>
            ) : (
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-80 overflow-y-auto">
                {driveFiles.map((file) => (
                  <li
                    key={file.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {file.name}
                      </div>
                      <div className="text-[11px] text-zinc-400 font-mono">
                        {new Date(file.modifiedTime).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {file.webViewLink && (
                        <a
                          href={file.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${file.name} in Google Drive`}
                          className="p-1.5 rounded-md text-zinc-500 hover:text-[#FF7300] hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => requestDeleteDriveFile(file)}
                        disabled={busyAction !== null}
                        aria-label={`Delete ${file.name} from Google Drive`}
                        className="p-1.5 rounded-md text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Mandatory Confirmation Modal for Destructive / Mutating Operations */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="workspace-confirm-title"
        >
          <div className="bg-white dark:bg-[#13161C] border border-zinc-200 dark:border-zinc-800 rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h3
              id="workspace-confirm-title"
              className="font-display font-semibold text-base text-zinc-900 dark:text-zinc-100"
            >
              {confirmAction.title}
            </h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
              {confirmAction.description}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const action = confirmAction;
                  setConfirmAction(null);
                  await action.onConfirm();
                }}
                className={`px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer ${
                  confirmAction.destructive
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-[#FF7300] hover:bg-[#E56700]'
                }`}
              >
                {confirmAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
