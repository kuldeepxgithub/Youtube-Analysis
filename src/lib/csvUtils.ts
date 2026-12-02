import type {
  ChannelReport,
  ContentFormat,
  RawChannelData,
  RawVideoRecord,
} from '../types/analytics';
import {
  formatDuration,
  isValidNumber,
  parseDurationToSeconds,
} from './metrics';
import { extractYouTubeVideoId, isSafeHttpUrl, parseYouTubeChannelUrl } from './urlParser';

const UTF8_BOM = '\uFEFF';
const FORMULA_TRIGGER_REGEX = /^[=+\-@\t\r]/;

/**
 * Protects against CSV / Spreadsheet Formula Injection (CWE-1236)
 * while keeping legitimate pure numeric values as raw numbers without abbreviations.
 */
export function escapeCsvCell(value: string | number | null | undefined, blankForMissing = false): string {
  if (value === null || value === undefined || value === '') {
    return blankForMissing ? '' : 'N/A';
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return blankForMissing ? '' : 'N/A';
    // Export raw numbers cleanly without K/L/M abbreviations
    return String(value);
  }

  let str = String(value);

  // Neutralize formula injection on text cells starting with =, +, -, @, tab, or CR
  if (FORMULA_TRIGGER_REGEX.test(str)) {
    str = `'${str}`;
  }

  // RFC 4180 escaping: quote if cell contains comma, quote, CR, or LF
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvString(rows: (string | number | null | undefined)[][], blankForMissing = false): string {
  const lines = rows.map((row) =>
    row.map((cell) => escapeCsvCell(cell, blankForMissing)).join(',')
  );
  return UTF8_BOM + lines.join('\r\n');
}

export function sanitizeChannelFilenamePart(name: string): string {
  const cleaned = (name || 'channel')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return cleaned || 'channel';
}

export function buildExportFilename(
  channelName: string,
  suffix?: string,
  date: Date = new Date()
): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const slug = sanitizeChannelFilenamePart(channelName);
  const part = suffix ? `${slug}_${suffix}` : slug;
  return `youtube_competitor_${part}_${yyyy}-${mm}-${dd}.csv`;
}

export function triggerCsvDownload(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getMetadataHeaderRows(report: ChannelReport): (string | number | null)[][] {
  const availabilitySummary =
    report.availabilityNotes.length > 0
      ? report.availabilityNotes.join(' | ')
      : 'Public metadata analyzed locally';

  return [
    ['Channel Name', report.channel.name],
    ['Channel URL', report.channel.url],
    ['Analysis Timestamp', report.analyzedAt],
    ['Data Source', report.source],
    ['Data Availability Status', availabilitySummary],
    [],
  ];
}

// 1. Export Latest 20 Videos CSV
export function generateLatestVideosCsv(report: ChannelReport): string {
  const header = [
    'Serial Number',
    'Video Title',
    'Video URL',
    'Published Date',
    'Days Since Publication',
    'Duration (Seconds)',
    'Duration (Formatted)',
    'Content Format',
    'Primary Content Category (App Estimate)',
    'Secondary Content Category (App Estimate)',
    'All Categories (App Estimate)',
    'Views',
    'Likes',
    'Comments',
    'Engagement Rate (%)',
    'Views Per Day',
    'Performance Score (%)',
    'Performance Classification',
    'Language (App Estimate)',
  ];

  const dataRows = report.videos.map((v) => [
    v.serialNumber,
    v.title,
    v.url,
    v.publishedAt ?? 'N/A',
    v.daysSincePublication ?? 'N/A',
    v.durationSeconds ?? 'N/A',
    v.durationFormatted,
    v.format,
    v.primaryCategory,
    v.secondaryCategory ?? 'N/A',
    v.allCategories.join(' | '),
    v.views ?? 'N/A',
    v.likes ?? 'N/A',
    v.comments ?? 'N/A',
    v.engagementRate !== null ? Number(v.engagementRate.toFixed(4)) : 'N/A',
    v.viewsPerDay !== null ? Number(v.viewsPerDay.toFixed(2)) : 'N/A',
    v.performanceScore !== null ? Number(v.performanceScore.toFixed(2)) : 'N/A',
    v.performanceClassification,
    v.language,
  ]);

  return buildCsvString([...getMetadataHeaderRows(report), header, ...dataRows]);
}

// 2. Export Channel Overview CSV
export function generateChannelOverviewCsv(report: ChannelReport): string {
  const rows: (string | number | null)[][] = [
    ...getMetadataHeaderRows(report),
    ['Metric', 'Value', 'Data Type'],
    ['Channel Name', report.channel.name, 'Actual Public Data'],
    ['Channel Handle', report.channel.handle ?? 'N/A', 'Actual Public Data'],
    ['Channel ID', report.channel.channelId ?? 'N/A', 'Actual Public Data'],
    ['Channel URL', report.channel.url, 'Actual Public Data'],
    ['Subscriber Count', report.channel.subscriberCount ?? report.channel.subscriberText ?? 'N/A', 'Actual Public Data'],
    ['Total Channel Views', report.channel.totalViews ?? 'N/A', 'Actual Public Data'],
    ['Total Uploaded Videos', report.channel.totalVideos ?? 'N/A', 'Actual Public Data'],
    ['Channel Creation Date', report.channel.createdDate ?? 'N/A', 'Actual Public Data'],
    ['Channel Description', report.channel.description ?? 'N/A', 'Actual Public Data'],
    ['Primary Niche', report.niche.primaryNiche, 'App-Generated Estimate'],
    ['Secondary Niches', report.niche.secondaryNiches.join(' | ') || 'N/A', 'App-Generated Estimate'],
    ['Classification Confidence (%)', report.niche.confidencePercent, 'App-Generated Estimate'],
    ['Content Language', report.niche.contentLanguage, 'App-Generated Estimate'],
    ['Dominant Content Format', report.niche.dominantFormat, 'Calculated Metric'],
    ['Total Videos Analyzed', report.kpis.totalVideosAnalyzed, 'Calculated Metric'],
    ['Total Views (Analyzed Batch)', report.kpis.totalViews ?? 'N/A', 'Calculated Metric'],
    ['Average Views', report.kpis.averageViews !== null ? Number(report.kpis.averageViews.toFixed(2)) : 'N/A', 'Calculated Metric'],
    ['Median Views', report.kpis.medianViews !== null ? Number(report.kpis.medianViews.toFixed(2)) : 'N/A', 'Calculated Metric'],
    ['Highest Views', report.kpis.highestViews ?? 'N/A', 'Calculated Metric'],
    ['Lowest Views', report.kpis.lowestViews ?? 'N/A', 'Calculated Metric'],
    ['Total Likes', report.kpis.totalLikes ?? 'N/A', 'Calculated Metric'],
    ['Average Likes', report.kpis.averageLikes !== null ? Number(report.kpis.averageLikes.toFixed(2)) : 'N/A', 'Calculated Metric'],
    ['Total Comments', report.kpis.totalComments ?? 'N/A', 'Calculated Metric'],
    ['Average Comments', report.kpis.averageComments !== null ? Number(report.kpis.averageComments.toFixed(2)) : 'N/A', 'Calculated Metric'],
    ['Average Engagement Rate (%)', report.kpis.averageEngagementRate !== null ? Number(report.kpis.averageEngagementRate.toFixed(4)) : 'N/A', 'Calculated Metric'],
    ['Average Video Duration (Seconds)', report.kpis.averageDurationSeconds !== null ? Math.round(report.kpis.averageDurationSeconds) : 'N/A', 'Calculated Metric'],
    ['Average Video Duration (Formatted)', formatDuration(report.kpis.averageDurationSeconds), 'Calculated Metric'],
    ['Upload Frequency (Per Week)', report.kpis.uploadFrequencyPerWeek !== null ? Number(report.kpis.uploadFrequencyPerWeek.toFixed(2)) : 'N/A', 'Calculated Metric'],
    ['Average Views Per Day', report.kpis.averageViewsPerDay !== null ? Number(report.kpis.averageViewsPerDay.toFixed(2)) : 'N/A', 'Calculated Metric'],
  ];

  return buildCsvString(rows);
}

// 3. Export Content Category Analysis CSV
export function generateCategoryAnalysisCsv(report: ChannelReport): string {
  const header = [
    'Content Category (App Estimate)',
    'Sample Size (Videos)',
    'Percentage of Total Uploads (%)',
    'Total Views',
    'Average Views',
    'Median Views',
    'Average Likes',
    'Average Comments',
    'Average Engagement Rate (%)',
    'Highest-Performing Video Title',
    'Highest-Performing Video Views',
    'Highest-Performing Video URL',
  ];

  const rows = report.categoryInsights.rows.map((r) => [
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
    r.highestPerformingVideo?.views ?? 'N/A',
    r.highestPerformingVideo?.url ?? 'N/A',
  ]);

  return buildCsvString([...getMetadataHeaderRows(report), header, ...rows]);
}

// 4. Export Competitor Comparison CSV
export function generateCompetitorComparisonCsv(reports: ChannelReport[]): string {
  const exportedAt = new Date().toISOString();
  const metaRows: (string | number | null)[][] = [
    ['Report Type', 'Multi-Competitor Comparison'],
    ['Export Timestamp', exportedAt],
    ['Channels Included', reports.length],
    [],
  ];

  const header = [
    'Channel Name',
    'Channel URL',
    'Analysis Timestamp',
    'Data Source',
    'Subscribers',
    'Primary Niche (App Estimate)',
    'Videos Analyzed',
    'Average Views',
    'Median Views',
    'Average Likes',
    'Average Comments',
    'Average Engagement Rate (%)',
    'Upload Frequency (Per Week)',
    'Best-Performing Category',
    'Dominant Content Format',
  ];

  const rows = reports.map((r) => [
    r.channel.name,
    r.channel.url,
    r.analyzedAt,
    r.source,
    r.channel.subscriberCount ?? r.channel.subscriberText ?? 'N/A',
    r.niche.primaryNiche,
    r.kpis.totalVideosAnalyzed,
    r.kpis.averageViews !== null ? Number(r.kpis.averageViews.toFixed(2)) : 'N/A',
    r.kpis.medianViews !== null ? Number(r.kpis.medianViews.toFixed(2)) : 'N/A',
    r.kpis.averageLikes !== null ? Number(r.kpis.averageLikes.toFixed(2)) : 'N/A',
    r.kpis.averageComments !== null ? Number(r.kpis.averageComments.toFixed(2)) : 'N/A',
    r.kpis.averageEngagementRate !== null ? Number(r.kpis.averageEngagementRate.toFixed(4)) : 'N/A',
    r.kpis.uploadFrequencyPerWeek !== null ? Number(r.kpis.uploadFrequencyPerWeek.toFixed(2)) : 'N/A',
    r.categoryInsights.highestPerforming?.category ?? 'N/A',
    r.niche.dominantFormat,
  ]);

  return buildCsvString([...metaRows, header, ...rows]);
}

// 5. Export Content Opportunities CSV
export function generateContentOpportunitiesCsv(report: ChannelReport): string {
  const opp = report.opportunities;
  const rows: (string | number | null)[][] = [
    ...getMetadataHeaderRows(report),
    ['Note', opp.disclaimer],
    [],
    ['Section', 'Item / Title', 'Category / Pattern', 'Sample Size / Detail', 'Rationale'],
    ...opp.highPerformingUnderuploaded.map((u) => [
      'High-Performing Underuploaded Topic',
      u.category,
      'Category Opportunity',
      `${u.videoCount} videos`,
      u.rationale,
    ]),
    ...opp.highEngagementTopics.map((e) => [
      'High-Engagement Topic',
      e.category,
      `${e.engagementRate.toFixed(2)}% engagement`,
      `${e.videoCount} videos`,
      e.rationale,
    ]),
    ...opp.contentGaps.map((g) => [
      'Potential Content Gap',
      g.gap,
      'Gap Analysis',
      '0 recent uploads',
      g.rationale,
    ]),
    ...opp.videoSeriesIdeas.map((s) => [
      'Video Series Idea',
      s.seriesTitle,
      'Series Concept',
      'Pattern-based',
      s.basis,
    ]),
    ...opp.suggestedTitles.map((t) => [
      `Suggested Video Title #${t.index}`,
      t.title,
      t.patternUsed,
      t.targetCategory,
      'Derived from observed competitor patterns (not a guaranteed outcome)',
    ]),
  ];

  return buildCsvString(rows);
}

// 5b. Export Keyword Performance Heatmap CSV
export function generateKeywordHeatmapCsv(report: ChannelReport): string {
  const hm = report.keywordHeatmap;
  const header = [
    'Term / Phrase',
    'N-gram Type',
    'Videos Containing Term',
    'Total Occurrences',
    '% of Analyzed Videos',
    'Avg Performance Score (%)',
    'Median Performance Score (%)',
    'Performance Lift vs Baseline (%)',
    'Weighted Impact Score',
    'Heat Tier',
    'Average Views',
  ];

  const rows = hm.allTerms.map((item) => [
    item.displayTerm,
    item.ngramSize === 1 ? 'Single Term' : `${item.ngramSize}-Word Phrase`,
    item.frequency,
    item.totalOccurrences,
    item.percentOfVideos,
    item.averagePerformanceScore ?? 'N/A',
    item.medianPerformanceScore ?? 'N/A',
    item.performanceLift ?? 'N/A',
    item.weightedImpactScore ?? 'N/A',
    item.heatTier,
    item.averageViews ?? 'N/A',
  ]);

  return buildCsvString([...getMetadataHeaderRows(report), header, ...rows]);
}

// 6. Export Complete Report CSV
export function generateCompleteReportCsv(report: ChannelReport): string {
  const sections = [
    '=== SECTION 1: CHANNEL OVERVIEW & KPIS ===',
    generateChannelOverviewCsv(report).replace(UTF8_BOM, ''),
    '',
    '=== SECTION 2: LATEST ANALYZED VIDEOS ===',
    generateLatestVideosCsv(report).replace(UTF8_BOM, ''),
    '',
    '=== SECTION 3: CONTENT CATEGORY PERFORMANCE ===',
    generateCategoryAnalysisCsv(report).replace(UTF8_BOM, ''),
    '',
    '=== SECTION 4: TITLE KEYWORD & PHRASE PERFORMANCE HEATMAP ===',
    generateKeywordHeatmapCsv(report).replace(UTF8_BOM, ''),
    '',
    '=== SECTION 5: CONTENT OPPORTUNITIES & SUGGESTED TITLES ===',
    generateContentOpportunitiesCsv(report).replace(UTF8_BOM, ''),
  ];
  return UTF8_BOM + sections.join('\r\n');
}

// 7. Blank Manual Import CSV Template
export function generateBlankImportTemplateCsv(): string {
  const header = [
    'title',
    'url',
    'published_date',
    'duration',
    'format',
    'views',
    'likes',
    'comments',
    'description',
  ];
  const emptyGuidanceRow = [
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
  ];
  return buildCsvString([header, emptyGuidanceRow], true);
}

/**
 * RFC 4180 compliant CSV/TSV parser supporting quoted fields, embedded newlines,
 * double-quote escaping, UTF-8 BOM, and Devanagari/Hindi characters.
 */
export function parseDelimitedText(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  if (!text.trim()) return [];

  // Auto-detect delimiter from first non-empty line (tab vs comma)
  const firstLineEnd = text.search(/\r?\n/);
  const firstLine = firstLineEnd === -1 ? text : text.slice(0, firstLineEnd);
  const commaCount = (firstLine.match(/,/g) || []).length;
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const delimiter = tabCount > commaCount ? '\t' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  // Push last field/row
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  // Filter out completely empty rows
  return rows.filter((r) => r.some((cell) => cell.length > 0));
}

export interface ManualImportInput {
  channelName: string;
  channelUrl: string;
  handle?: string;
  subscriberCount?: string;
  totalViews?: string;
  totalVideos?: string;
  createdDate?: string;
  description?: string;
  csvText: string;
  source: 'manual-csv' | 'manual-paste';
}

export interface ParsedImportResult {
  ok: boolean;
  error?: string;
  warnings: string[];
  data?: RawChannelData;
}

function parseOptionalMetricNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.trim();
  if (!cleaned || /^(n\/a|na|null|none|disabled|hidden|-|--)$/i.test(cleaned)) {
    return null;
  }
  const normalized = cleaned.replace(/,/g, '');
  const suffixMatch = normalized.match(/^(\d+(?:\.\d+)?)\s*([kmb])$/i);
  if (suffixMatch) {
    const num = Number(suffixMatch[1]);
    const mult =
      suffixMatch[2].toLowerCase() === 'b'
        ? 1_000_000_000
        : suffixMatch[2].toLowerCase() === 'm'
          ? 1_000_000
          : 1_000;
    return Math.round(num * mult);
  }
  const num = Number(normalized);
  if (Number.isFinite(num) && num >= 0) return num;
  return null;
}

function normalizeFormat(raw: string | undefined, url: string, durationSec: number | null): ContentFormat {
  const lower = (raw || '').trim().toLowerCase();
  if (lower.includes('short') || url.includes('/shorts/')) return 'Short';
  if (lower.includes('live') || lower.includes('stream') || url.includes('/live/')) return 'Livestream';
  if (lower.includes('long') || lower.includes('video')) return 'Long-form';
  if (isValidNumber(durationSec) && durationSec > 0 && durationSec <= 60) return 'Short';
  return 'Long-form';
}

export function parseManualImport(input: ManualImportInput): ParsedImportResult {
  const warnings: string[] = [];

  if (!input.channelName.trim()) {
    return { ok: false, error: 'Please provide the channel name.', warnings };
  }

  let normalizedChannelUrl = input.channelUrl.trim();
  if (normalizedChannelUrl) {
    const parsedUrl = parseYouTubeChannelUrl(normalizedChannelUrl);
    if (!parsedUrl.valid) {
      return {
        ok: false,
        error: `Channel URL error: ${parsedUrl.error}`,
        warnings,
      };
    }
    normalizedChannelUrl = parsedUrl.normalizedUrl;
  } else {
    normalizedChannelUrl = `https://www.youtube.com/@${sanitizeChannelFilenamePart(input.channelName)}`;
  }

  const rows = parseDelimitedText(input.csvText);
  if (rows.length < 2) {
    return {
      ok: false,
      error:
        'Invalid CSV/table input: Please include a header row and at least one video row. Download the blank CSV template for the exact column format.',
      warnings,
    };
  }

  const headers = rows[0].map((h) =>
    h
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
  );

  const colIndex = (aliases: string[]): number => {
    for (const alias of aliases) {
      const idx = headers.indexOf(alias);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const titleIdx = colIndex(['title', 'video_title', 'name']);
  const urlIdx = colIndex(['url', 'video_url', 'link', 'video_link', 'video_id']);
  const dateIdx = colIndex(['published_date', 'published_at', 'publish_date', 'date', 'upload_date']);
  const durationIdx = colIndex(['duration', 'video_duration', 'duration_seconds', 'length']);
  const formatIdx = colIndex(['format', 'content_format', 'type']);
  const viewsIdx = colIndex(['views', 'view_count']);
  const likesIdx = colIndex(['likes', 'like_count']);
  const commentsIdx = colIndex(['comments', 'comment_count']);
  const descIdx = colIndex(['description', 'video_description', 'desc']);
  const statusIdx = colIndex(['status', 'live_status']);

  if (titleIdx === -1) {
    return {
      ok: false,
      error:
        'Missing required "title" column in header row. Expected columns: title, url, published_date, duration, format, views, likes, comments, description.',
      warnings,
    };
  }

  const rawVideos: RawVideoRecord[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const title = (r[titleIdx] || '').trim();
    if (!title) {
      warnings.push(`Row ${i + 1} skipped: missing video title.`);
      continue;
    }

    const rawUrl = urlIdx !== -1 ? (r[urlIdx] || '').trim() : '';
    const extractedId = rawUrl ? extractYouTubeVideoId(rawUrl) : null;
    const videoId = extractedId || `manual_${i}_${title.slice(0, 16).replace(/\W+/g, '')}`;
    const safeUrl =
      rawUrl && isSafeHttpUrl(rawUrl)
        ? rawUrl
        : extractedId
          ? `https://www.youtube.com/watch?v=${extractedId}`
          : normalizedChannelUrl;

    const thumbnailUrl = extractedId
      ? `https://i.ytimg.com/vi/${extractedId}/hqdefault.jpg`
      : null;

    const rawDate = dateIdx !== -1 ? (r[dateIdx] || '').trim() : '';
    let publishedAt: string | null = null;
    if (rawDate) {
      const parsedDate = new Date(rawDate);
      if (!Number.isNaN(parsedDate.getTime())) {
        publishedAt = parsedDate.toISOString();
      } else {
        warnings.push(`Row ${i + 1}: unparseable date "${rawDate}" recorded as N/A.`);
      }
    }

    const durationSeconds =
      durationIdx !== -1 ? parseDurationToSeconds(r[durationIdx]) : null;
    const format = normalizeFormat(formatIdx !== -1 ? r[formatIdx] : undefined, safeUrl, durationSeconds);

    const views = viewsIdx !== -1 ? parseOptionalMetricNumber(r[viewsIdx]) : null;
    const likes = likesIdx !== -1 ? parseOptionalMetricNumber(r[likesIdx]) : null;
    const comments = commentsIdx !== -1 ? parseOptionalMetricNumber(r[commentsIdx]) : null;
    const description = descIdx !== -1 ? (r[descIdx] || '').trim() || null : null;

    const statusVal = statusIdx !== -1 ? (r[statusIdx] || '').toLowerCase() : '';
    const isUpcoming = statusVal.includes('upcoming') || statusVal.includes('scheduled') || statusVal.includes('premiere');
    const isLiveNow = statusVal === 'live' || statusVal.includes('live now') || statusVal.includes('active');

    rawVideos.push({
      videoId,
      title,
      url: safeUrl,
      thumbnailUrl,
      publishedAt,
      durationSeconds,
      format,
      views,
      likes,
      comments,
      description,
      isUpcoming,
      isLiveNow,
    });
  }

  if (rawVideos.length === 0) {
    return {
      ok: false,
      error: 'No valid video rows were found in the imported CSV/data.',
      warnings,
    };
  }

  const data: RawChannelData = {
    channelId: null,
    name: input.channelName.trim(),
    handle: input.handle?.trim() || null,
    url: normalizedChannelUrl,
    avatarUrl: null,
    subscriberCount: parseOptionalMetricNumber(input.subscriberCount),
    subscriberText: input.subscriberCount?.trim() || null,
    totalViews: parseOptionalMetricNumber(input.totalViews),
    totalVideos: parseOptionalMetricNumber(input.totalVideos),
    createdDate: input.createdDate?.trim() || null,
    description: input.description?.trim() || null,
    source: input.source,
    availabilityNotes: [
      `Imported manually via ${input.source === 'manual-csv' ? 'CSV file' : 'pasted data'} (${rawVideos.length} rows parsed).`,
      ...warnings,
    ],
    limitations: [
      'Metrics reflect user-imported public values; missing fields are preserved as N/A and never replaced with zero.',
      'Private YouTube Studio analytics (CTR, impressions, retention, watch time, demographics, revenue) are unavailable.',
    ],
    rawVideos,
  };

  return { ok: true, warnings, data };
}
