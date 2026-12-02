import type {
  AnalyzedVideo,
  ChannelReport,
  RawChannelData,
  RawVideoRecord,
} from '../types/analytics';
import { computeCategoryInsights } from './categoryAnalysis';
import { classifyChannelNiche, classifyVideo } from './classifier';
import {
  calculateDaysSincePublication,
  calculateEngagementRate,
  calculatePerformanceScore,
  calculateViewsPerDay,
  classifyPerformance,
  computeComparableMedians,
  computeKPISummary,
  formatDuration,
} from './metrics';
import { buildKeywordPerformanceHeatmap } from './keywordHeatmap';
import { buildContentOpportunities, buildStrategyAnalysis } from './strategyEngine';

/**
 * Orchestrates full local channel analysis from RawChannelData:
 * - Excludes upcoming videos and currently active livestreams
 * - Removes duplicate videos by videoId / normalized URL
 * - Sorts newest-to-oldest by publication date
 * - Caps at latest 20 completed uploads
 * - Runs local niche/education classification, KPI calculations, category performance,
 *   strategy analysis, and content opportunity discovery.
 */
export function buildChannelReport(
  raw: RawChannelData,
  referenceDate: Date = new Date()
): ChannelReport {
  let upcomingCount = raw.excludedCount?.upcoming ?? 0;
  let activeLiveCount = raw.excludedCount?.activeLivestreams ?? 0;
  let duplicateCount = raw.excludedCount?.duplicates ?? 0;

  const seenIds = new Set<string>();
  const completedUnique: RawVideoRecord[] = [];

  for (const v of raw.rawVideos) {
    if (v.isUpcoming) {
      upcomingCount++;
      continue;
    }
    if (v.isLiveNow) {
      activeLiveCount++;
      continue;
    }

    const dedupeKey = (v.videoId || v.url || v.title).trim().toLowerCase();
    if (seenIds.has(dedupeKey)) {
      duplicateCount++;
      continue;
    }
    seenIds.add(dedupeKey);
    completedUnique.push(v);
  }

  // Sort newest to oldest by publication date (unknown dates placed after dated uploads)
  completedUnique.sort((a, b) => {
    const tA = a.publishedAt ? new Date(a.publishedAt).getTime() : Number.NEGATIVE_INFINITY;
    const tB = b.publishedAt ? new Date(b.publishedAt).getTime() : Number.NEGATIVE_INFINITY;
    if (Number.isNaN(tA) && Number.isNaN(tB)) return 0;
    if (Number.isNaN(tA)) return 1;
    if (Number.isNaN(tB)) return -1;
    return tB - tA;
  });

  // Cap at latest 20 completed uploads
  const latest20 = completedUnique.slice(0, 20);

  // Classify channel niche first so video-level classifier knows if it is an education channel
  const niche = classifyChannelNiche(raw.name, raw.description, latest20);

  // Compute comparable peer medians for performance scoring
  const { overallMedian, formatMedians } = computeComparableMedians(latest20);

  const analyzedVideos: AnalyzedVideo[] = latest20.map((v, idx) => {
    const daysSincePublication = calculateDaysSincePublication(v.publishedAt, referenceDate);
    const engagementRate = calculateEngagementRate(v.views, v.likes, v.comments);
    const viewsPerDay = calculateViewsPerDay(v.views, daysSincePublication);

    const sameFormatMedian = formatMedians[v.format]?.median ?? null;
    const comparableMedian = sameFormatMedian !== null ? sameFormatMedian : overallMedian;
    const comparisonBasis: AnalyzedVideo['comparisonBasis'] =
      sameFormatMedian !== null
        ? 'same-format-median'
        : overallMedian !== null
          ? 'overall-median'
          : 'unavailable';

    const performanceScore = calculatePerformanceScore(v.views, comparableMedian);
    const performanceClassification = classifyPerformance(performanceScore);

    const cls = classifyVideo(v.title, v.description, niche.isEducationChannel);

    return {
      ...v,
      serialNumber: idx + 1,
      daysSincePublication,
      durationFormatted: formatDuration(v.durationSeconds),
      primaryCategory: cls.primaryCategory,
      secondaryCategory: cls.secondaryCategory,
      allCategories: cls.allCategories,
      educationCategories: cls.educationCategories,
      educationPurposes: cls.educationPurposes,
      engagementRate,
      viewsPerDay,
      performanceScore,
      performanceClassification,
      comparisonBasis,
      language: cls.language,
    };
  });

  const kpis = computeKPISummary(analyzedVideos, 'all');
  const categoryInsights = computeCategoryInsights(analyzedVideos);
  const strategy = buildStrategyAnalysis(analyzedVideos, kpis, niche, categoryInsights);
  const opportunities = buildContentOpportunities(
    analyzedVideos,
    kpis,
    niche,
    categoryInsights,
    strategy
  );
  const keywordHeatmap = buildKeywordPerformanceHeatmap(analyzedVideos);

  const availabilityNotes = [...raw.availabilityNotes];
  if (latest20.length < 20) {
    availabilityNotes.push(
      `Only ${latest20.length} completed public upload${latest20.length === 1 ? '' : 's'} available (fewer than 20).`
    );
  }
  if (upcomingCount > 0 || activeLiveCount > 0) {
    availabilityNotes.push(
      `Excluded ${upcomingCount} upcoming upload${upcomingCount === 1 ? '' : 's'} and ${activeLiveCount} active livestream${activeLiveCount === 1 ? '' : 's'} from completed performance metrics.`
    );
  }
  if (duplicateCount > 0) {
    availabilityNotes.push(
      `Removed ${duplicateCount} duplicate video entry${duplicateCount === 1 ? '' : ' entries'}.`
    );
  }
  if (raw.subscriberCount === null && !raw.subscriberText) {
    availabilityNotes.push('Subscriber count is hidden or unavailable from public channel metadata.');
  }

  const missingLikes = analyzedVideos.filter((v) => v.likes === null).length;
  const missingComments = analyzedVideos.filter((v) => v.comments === null).length;
  if (missingLikes > 0) {
    availabilityNotes.push(
      `Like counts unavailable or hidden on ${missingLikes} of ${analyzedVideos.length} videos (preserved as N/A).`
    );
  }
  if (missingComments > 0) {
    availabilityNotes.push(
      `Comment counts disabled or unavailable on ${missingComments} of ${analyzedVideos.length} videos (preserved as N/A).`
    );
  }

  const reportId = `${(raw.channelId || raw.handle || raw.name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')}_${referenceDate.getTime()}`;

  return {
    id: reportId,
    analyzedAt: referenceDate.toISOString(),
    channel: {
      channelId: raw.channelId,
      name: raw.name,
      handle: raw.handle,
      url: raw.url,
      avatarUrl: raw.avatarUrl,
      subscriberCount: raw.subscriberCount,
      subscriberText: raw.subscriberText,
      totalViews: raw.totalViews,
      totalVideos: raw.totalVideos,
      createdDate: raw.createdDate,
      description: raw.description,
    },
    source: raw.source,
    availabilityNotes: Array.from(new Set(availabilityNotes)),
    limitations: Array.from(
      new Set([
        ...raw.limitations,
        'Classifications (niche, content categories, language) are app-generated local estimates, not official YouTube labels.',
        'Private YouTube Studio metrics (CTR, impressions, watch time, retention, demographics, revenue) are never accessible.',
      ])
    ),
    excludedCount: {
      upcoming: upcomingCount,
      activeLivestreams: activeLiveCount,
      duplicates: duplicateCount,
    },
    videos: analyzedVideos,
    kpis,
    niche,
    categoryInsights,
    strategy,
    opportunities,
    keywordHeatmap,
  };
}
