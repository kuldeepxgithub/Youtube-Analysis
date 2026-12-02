import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type { ChannelReport } from '../types/analytics';
import {
  buildExportFilename,
  generateCompleteReportCsv,
} from './csvUtils';
import {
  formatCompactNumber,
  formatDuration,
  formatPercent,
} from './metrics';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/gmail.compose',
] as const;

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  provider.addScope(scope);
}

// Strictly in-memory token cache (never written to localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export function initWorkspaceAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function signInWithGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string;
}> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google sign-in completed, but no Workspace access token was returned.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getWorkspaceAccessToken(): string | null {
  return cachedAccessToken;
}

export async function signOutGoogleWorkspace(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}

function requireToken(): string {
  if (!cachedAccessToken) {
    throw new Error('Please sign in with Google to use Google Workspace features.');
  }
  return cachedAccessToken;
}

async function handleApiResponse<T>(res: Response, serviceName: string): Promise<T> {
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      if (body?.error?.message) detail = body.error.message;
    } catch {
      // ignore non-JSON body
    }
    if (res.status === 401) {
      cachedAccessToken = null;
      throw new Error(`${serviceName} session expired. Please sign in with Google again.`);
    }
    throw new Error(`${serviceName} request failed: ${detail}`);
  }
  return (await res.json()) as T;
}

// ---------------------------------------------------------------------------
// 1. Google Docs — Export Competitor Strategy & Keyword Heatmap Brief
// ---------------------------------------------------------------------------
export async function exportReportToGoogleDoc(report: ChannelReport): Promise<{
  documentId: string;
  title: string;
  url: string;
}> {
  const token = requireToken();
  const dateStr = new Date().toISOString().slice(0, 10);
  const docTitle = `YT Competitor Brief — ${report.channel.name} (${dateStr})`;

  const created = await handleApiResponse<{ documentId: string; title: string }>(
    await fetch('https://docs.googleapis.com/v1/documents', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: docTitle }),
    }),
    'Google Docs'
  );

  const topKeywords = report.keywordHeatmap.topCorrelatedTerms
    .slice(0, 8)
    .map(
      (k, idx) =>
        `${idx + 1}. "${k.displayTerm}" (${k.ngramSize === 1 ? 'Term' : 'Phrase'}) — ${k.frequency} videos, Avg Performance Score: ${formatPercent(k.averagePerformanceScore, 1)}, Avg Views: ${formatCompactNumber(k.averageViews)}`
    )
    .join('\n');

  const topVideos = report.videos
    .slice(0, 10)
    .map(
      (v) =>
        `${v.serialNumber}. ${v.title} | ${v.format} | Views: ${formatCompactNumber(v.views)} | Score: ${formatPercent(v.performanceScore, 1)} (${v.performanceClassification})`
    )
    .join('\n');

  const recommendations = report.strategy.recommendations
    .map((r, i) => `${i + 1}. ${r.title}\n   Evidence: ${r.evidence}\n   Action: ${r.action}`)
    .join('\n');

  const suggestedTitles = report.opportunities.suggestedTitles
    .map((t) => `${t.index}. ${t.title} [${t.targetCategory}]`)
    .join('\n');

  const bodyText = [
    `YT COMPETITOR INTELLIGENCE BRIEF: ${report.channel.name}`,
    `Channel URL: ${report.channel.url}`,
    `Analyzed At: ${report.analyzedAt} | Data Source: ${report.source}`,
    '',
    '1. CHANNEL OVERVIEW & KPIS',
    `Primary Niche (App Estimate): ${report.niche.primaryNiche} (${report.niche.confidenceLabel} confidence, ${report.niche.confidencePercent}%)`,
    `Dominant Format: ${report.niche.dominantFormat} | Language: ${report.niche.contentLanguage}`,
    `Videos Analyzed: ${report.kpis.totalVideosAnalyzed}`,
    `Average Views: ${formatCompactNumber(report.kpis.averageViews)} | Median Views: ${formatCompactNumber(report.kpis.medianViews)}`,
    `Average Engagement Rate: ${formatPercent(report.kpis.averageEngagementRate)} | Upload Frequency: ${report.kpis.uploadFrequencyPerWeek !== null ? `${report.kpis.uploadFrequencyPerWeek.toFixed(1)}/week` : 'N/A'}`,
    `Average Video Duration: ${formatDuration(report.kpis.averageDurationSeconds)}`,
    '',
    '2. TOP PERFORMANCE-WEIGHTED TITLE KEYWORDS & PHRASES',
    topKeywords || 'Not enough title/score data.',
    '',
    '3. STRATEGY RECOMMENDATIONS (EVIDENCE-BASED)',
    recommendations || 'No strategy recommendations generated.',
    '',
    '4. RECENT ANALYZED UPLOADS (TOP 10)',
    topVideos || 'No uploads analyzed.',
    '',
    '5. SUGGESTED VIDEO TITLES TO TEST (HYPOTHESES)',
    suggestedTitles || 'No suggestions generated.',
    '',
    'DISCLOSURES',
    report.niche.disclaimer,
    report.strategy.privateAnalyticsDisclaimer,
    report.opportunities.disclaimer,
  ].join('\n');

  await handleApiResponse(
    await fetch(`https://docs.googleapis.com/v1/documents/${created.documentId}:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              location: { index: 1 },
              text: bodyText,
            },
          },
        ],
      }),
    }),
    'Google Docs'
  );

  return {
    documentId: created.documentId,
    title: docTitle,
    url: `https://docs.google.com/document/d/${created.documentId}/edit`,
  };
}

// ---------------------------------------------------------------------------
// 2. Google Sheets — Export Multi-Tab Analytics Workbook + Import Sheet Metadata
// ---------------------------------------------------------------------------
export async function exportReportToGoogleSheet(
  report: ChannelReport,
  comparisonReports: ChannelReport[] = []
): Promise<{
  spreadsheetId: string;
  title: string;
  url: string;
}> {
  const token = requireToken();
  const dateStr = new Date().toISOString().slice(0, 10);
  const sheetTitle = `YT Competitor Data — ${report.channel.name} (${dateStr})`;

  const sheetsConfig = [
    { properties: { title: 'Channel Overview' } },
    { properties: { title: 'Latest 20 Videos' } },
    { properties: { title: 'Keyword Heatmap' } },
    { properties: { title: 'Content Categories' } },
  ];
  if (comparisonReports.length > 0) {
    sheetsConfig.push({ properties: { title: 'Competitor Comparison' } });
  }

  const created = await handleApiResponse<{
    spreadsheetId: string;
    spreadsheetUrl: string;
  }>(
    await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        properties: { title: sheetTitle },
        sheets: sheetsConfig,
      }),
    }),
    'Google Sheets'
  );

  const overviewValues = [
    ['Metric', 'Value', 'Data Type'],
    ['Channel Name', report.channel.name, 'Actual Public Data'],
    ['Channel URL', report.channel.url, 'Actual Public Data'],
    ['Handle', report.channel.handle ?? 'N/A', 'Actual Public Data'],
    ['Subscribers', report.channel.subscriberCount ?? report.channel.subscriberText ?? 'N/A', 'Actual Public Data'],
    ['Analysis Timestamp', report.analyzedAt, 'Metadata'],
    ['Data Source', report.source, 'Metadata'],
    ['Primary Niche', report.niche.primaryNiche, 'App-Generated Estimate'],
    ['Content Language', report.niche.contentLanguage, 'App-Generated Estimate'],
    ['Dominant Format', report.niche.dominantFormat, 'Calculated Metric'],
    ['Videos Analyzed', report.kpis.totalVideosAnalyzed, 'Calculated Metric'],
    ['Total Views', report.kpis.totalViews ?? 'N/A', 'Calculated Metric'],
    ['Average Views', report.kpis.averageViews ?? 'N/A', 'Calculated Metric'],
    ['Median Views', report.kpis.medianViews ?? 'N/A', 'Calculated Metric'],
    ['Average Likes', report.kpis.averageLikes ?? 'N/A', 'Calculated Metric'],
    ['Average Comments', report.kpis.averageComments ?? 'N/A', 'Calculated Metric'],
    ['Average Engagement Rate (%)', report.kpis.averageEngagementRate ?? 'N/A', 'Calculated Metric'],
    ['Upload Frequency (Per Week)', report.kpis.uploadFrequencyPerWeek ?? 'N/A', 'Calculated Metric'],
  ];

  const videoValues = [
    [
      'Serial #',
      'Video Title',
      'Video URL',
      'Published Date',
      'Days Since Publication',
      'Duration (s)',
      'Format',
      'Primary Category',
      'Secondary Category',
      'Views',
      'Likes',
      'Comments',
      'Engagement Rate (%)',
      'Views/Day',
      'Performance Score (%)',
      'Classification',
    ],
    ...report.videos.map((v) => [
      v.serialNumber,
      v.title,
      v.url,
      v.publishedAt ?? 'N/A',
      v.daysSincePublication ?? 'N/A',
      v.durationSeconds ?? 'N/A',
      v.format,
      v.primaryCategory,
      v.secondaryCategory ?? 'N/A',
      v.views ?? 'N/A',
      v.likes ?? 'N/A',
      v.comments ?? 'N/A',
      v.engagementRate !== null ? Number(v.engagementRate.toFixed(4)) : 'N/A',
      v.viewsPerDay !== null ? Number(v.viewsPerDay.toFixed(2)) : 'N/A',
      v.performanceScore !== null ? Number(v.performanceScore.toFixed(2)) : 'N/A',
      v.performanceClassification,
    ]),
  ];

  const keywordValues = [
    [
      'Term / Phrase',
      'Type',
      'Video Frequency',
      '% of Analyzed Videos',
      'Avg Performance Score (%)',
      'Median Performance Score (%)',
      'Lift vs Baseline (%)',
      'Weighted Impact Score',
      'Heat Tier',
      'Avg Views',
    ],
    ...report.keywordHeatmap.allTerms.map((k) => [
      k.displayTerm,
      k.ngramSize === 1 ? 'Single Term' : `${k.ngramSize}-Word Phrase`,
      k.frequency,
      k.percentOfVideos,
      k.averagePerformanceScore ?? 'N/A',
      k.medianPerformanceScore ?? 'N/A',
      k.performanceLift ?? 'N/A',
      k.weightedImpactScore ?? 'N/A',
      k.heatTier,
      k.averageViews ?? 'N/A',
    ]),
  ];

  const categoryValues = [
    [
      'Category',
      'Sample Size',
      '% of Uploads',
      'Total Views',
      'Average Views',
      'Median Views',
      'Avg Likes',
      'Avg Comments',
      'Engagement Rate (%)',
      'Highest-Performing Video',
    ],
    ...report.categoryInsights.rows.map((r) => [
      r.category,
      r.videoCount,
      r.percentOfUploads,
      r.totalViews ?? 'N/A',
      r.averageViews !== null ? Number(r.averageViews.toFixed(2)) : 'N/A',
      r.medianViews !== null ? Number(r.medianViews.toFixed(2)) : 'N/A',
      r.averageLikes !== null ? Number(r.averageLikes.toFixed(2)) : 'N/A',
      r.averageComments !== null ? Number(r.averageComments.toFixed(2)) : 'N/A',
      r.engagementRate !== null ? Number(r.engagementRate.toFixed(4)) : 'N/A',
      r.highestPerformingVideo?.title ?? 'N/A',
    ]),
  ];

  const dataRanges: { range: string; values: (string | number)[][] }[] = [
    { range: "'Channel Overview'!A1", values: overviewValues },
    { range: "'Latest 20 Videos'!A1", values: videoValues },
    { range: "'Keyword Heatmap'!A1", values: keywordValues },
    { range: "'Content Categories'!A1", values: categoryValues },
  ];

  if (comparisonReports.length > 0) {
    dataRanges.push({
      range: "'Competitor Comparison'!A1",
      values: [
        [
          'Channel Name',
          'Subscribers',
          'Primary Niche',
          'Average Views',
          'Median Views',
          'Average Likes',
          'Average Comments',
          'Engagement Rate (%)',
          'Upload Frequency (/wk)',
          'Best Category',
          'Dominant Format',
        ],
        ...comparisonReports.map((r) => [
          r.channel.name,
          r.channel.subscriberCount ?? r.channel.subscriberText ?? 'N/A',
          r.niche.primaryNiche,
          r.kpis.averageViews ?? 'N/A',
          r.kpis.medianViews ?? 'N/A',
          r.kpis.averageLikes ?? 'N/A',
          r.kpis.averageComments ?? 'N/A',
          r.kpis.averageEngagementRate ?? 'N/A',
          r.kpis.uploadFrequencyPerWeek ?? 'N/A',
          r.categoryInsights.highestPerforming?.category ?? 'N/A',
          r.niche.dominantFormat,
        ]),
      ],
    });
  }

  await handleApiResponse(
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${created.spreadsheetId}/values:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          valueInputOption: 'RAW',
          data: dataRanges,
        }),
      }
    ),
    'Google Sheets'
  );

  return {
    spreadsheetId: created.spreadsheetId,
    title: sheetTitle,
    url: created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
  };
}

// ---------------------------------------------------------------------------
// 3. Google Drive — Upload CSV Report, List App-Created Files, Delete File
// ---------------------------------------------------------------------------
export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  webViewLink?: string;
}

export async function saveCompleteCsvToGoogleDrive(report: ChannelReport): Promise<DriveFileSummary> {
  const token = requireToken();
  const csvContent = generateCompleteReportCsv(report);
  const filename = buildExportFilename(report.channel.name, 'complete');
  const boundary = 'ytci_drive_upload_boundary_2026';

  const metadata = JSON.stringify({
    name: filename,
    mimeType: 'text/csv',
    description: `YT Competitor Intelligence report for ${report.channel.name} (${report.analyzedAt})`,
  });

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: text/csv; charset=UTF-8',
    '',
    csvContent,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await handleApiResponse<DriveFileSummary>(
    await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,webViewLink',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      }
    ),
    'Google Drive'
  );

  return res;
}

export async function listAppDriveFiles(): Promise<DriveFileSummary[]> {
  const token = requireToken();
  const params = new URLSearchParams({
    pageSize: '20',
    orderBy: 'modifiedTime desc',
    q: 'trashed = false',
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink)',
  });

  const data = await handleApiResponse<{ files?: DriveFileSummary[] }>(
    await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    }),
    'Google Drive'
  );

  return data.files || [];
}

/**
 * Deletes an app-created file in Google Drive.
 * Caller MUST display an explicit user confirmation dialog before invoking.
 */
export async function deleteAppDriveFile(fileId: string): Promise<void> {
  const token = requireToken();
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok && res.status !== 204) {
    await handleApiResponse(res, 'Google Drive');
  }
}

// ---------------------------------------------------------------------------
// 4. Gmail — Create Draft or Send Summary Email (Explicit Confirmation Required)
// ---------------------------------------------------------------------------
function base64UrlEncodeUtf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeMimeHeaderUtf8(text: string): string {
  if (/^[\x20-\x7E]*$/.test(text)) return text;
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

export function buildGmailSummaryDraftText(
  report: ChannelReport,
  linkedDocUrl?: string,
  linkedSheetUrl?: string
): { subject: string; body: string } {
  const topTerms = report.keywordHeatmap.topCorrelatedTerms
    .slice(0, 5)
    .map(
      (k) =>
        `• "${k.displayTerm}" — ${k.frequency} videos, Avg Performance Score: ${formatPercent(k.averagePerformanceScore, 1)}`
    )
    .join('\n');

  const topRecs = report.strategy.recommendations
    .slice(0, 3)
    .map((r) => `• ${r.title}: ${r.evidence}`)
    .join('\n');

  const links: string[] = [];
  if (linkedDocUrl) links.push(`Google Doc Brief: ${linkedDocUrl}`);
  if (linkedSheetUrl) links.push(`Google Sheet Workbook: ${linkedSheetUrl}`);

  const subject = `YT Competitor Report: ${report.channel.name} (${report.niche.primaryNiche})`;
  const body = [
    `YT Competitor Intelligence Summary — ${report.channel.name}`,
    `Channel URL: ${report.channel.url}`,
    `Analyzed: ${new Date(report.analyzedAt).toLocaleString()}`,
    '',
    `Key Metrics (${report.kpis.totalVideosAnalyzed} completed uploads):`,
    `• Average Views: ${formatCompactNumber(report.kpis.averageViews)} | Median Views: ${formatCompactNumber(report.kpis.medianViews)}`,
    `• Average Engagement Rate: ${formatPercent(report.kpis.averageEngagementRate)}`,
    `• Upload Cadence: ${report.kpis.uploadFrequencyPerWeek !== null ? `${report.kpis.uploadFrequencyPerWeek.toFixed(1)} uploads/week` : 'N/A'}`,
    `• Primary Niche (Estimate): ${report.niche.primaryNiche} (${report.niche.contentLanguage})`,
    '',
    'Top Performance-Correlated Title Keywords & Phrases:',
    topTerms || '• Not enough scored titles available.',
    '',
    'Evidence-Based Strategy Takeaways:',
    topRecs || '• Expand sample size for additional recommendations.',
    ...(links.length > 0 ? ['', 'Workspace Links:', ...links] : []),
    '',
    'Note: Classifications are local estimates and private YouTube Studio metrics (CTR, retention, impressions, revenue) are not included.',
  ].join('\n');

  return { subject, body };
}

export async function sendOrDraftGmailReport(params: {
  to: string;
  subject: string;
  body: string;
  mode: 'send' | 'draft';
}): Promise<{ id: string; mode: 'send' | 'draft' }> {
  const token = requireToken();
  const cleanTo = params.to.replace(/[\r\n]/g, '').trim();
  const cleanSubject = params.subject.replace(/[\r\n]/g, '').trim();

  if (!cleanTo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanTo)) {
    throw new Error('Please enter a valid recipient email address.');
  }

  const rawMime = [
    `To: ${cleanTo}`,
    `Subject: ${encodeMimeHeaderUtf8(cleanSubject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    params.body,
  ].join('\r\n');

  const raw = base64UrlEncodeUtf8(rawMime);

  if (params.mode === 'draft') {
    const res = await handleApiResponse<{ id: string }>(
      await fetch('https://gmail.googleapis.com/gmail/v1/users/me/drafts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message: { raw } }),
      }),
      'Gmail'
    );
    return { id: res.id, mode: 'draft' };
  }

  const res = await handleApiResponse<{ id: string }>(
    await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    }),
    'Gmail'
  );
  return { id: res.id, mode: 'send' };
}
