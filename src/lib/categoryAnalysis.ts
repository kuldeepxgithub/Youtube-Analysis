import type {
  AnalyzedVideo,
  CategoryInsights,
  CategoryPerformanceRow,
} from '../types/analytics';
import {
  calculateAverage,
  calculateMedian,
  calculateSum,
  isValidNumber,
} from './metrics';

/**
 * Computes multi-label content category performance.
 * Because a video can belong to multiple categories (especially for educational channels),
 * each category's sample size is explicitly tracked and displayed.
 */
export function computeCategoryInsights(videos: AnalyzedVideo[]): CategoryInsights {
  if (videos.length === 0) {
    return {
      rows: [],
      mostFrequentlyUploaded: null,
      highestPerforming: null,
      lowestPerforming: null,
      highEngagementCategories: [],
      underservedCategories: [],
    };
  }

  const map = new Map<string, AnalyzedVideo[]>();

  for (const video of videos) {
    const categories =
      video.allCategories.length > 0 ? video.allCategories : [video.primaryCategory];
    for (const cat of categories) {
      const list = map.get(cat) || [];
      list.push(video);
      map.set(cat, list);
    }
  }

  const totalUploads = videos.length;
  const rows: CategoryPerformanceRow[] = [];

  for (const [category, catVideos] of map.entries()) {
    const sortedByViews = [...catVideos].sort((a, b) => (b.views ?? -1) - (a.views ?? -1));
    const topVid = sortedByViews[0];

    rows.push({
      category,
      videoCount: catVideos.length,
      percentOfUploads: Math.round((catVideos.length / totalUploads) * 1000) / 10,
      totalViews: calculateSum(catVideos.map((v) => v.views)),
      averageViews: calculateAverage(catVideos.map((v) => v.views)),
      medianViews: calculateMedian(catVideos.map((v) => v.views)),
      averageLikes: calculateAverage(catVideos.map((v) => v.likes)),
      averageComments: calculateAverage(catVideos.map((v) => v.comments)),
      engagementRate: calculateAverage(catVideos.map((v) => v.engagementRate)),
      highestPerformingVideo: topVid
        ? {
            title: topVid.title,
            url: topVid.url,
            views: topVid.views,
          }
        : null,
    });
  }

  // Sort primarily by videoCount desc, then averageViews desc
  rows.sort((a, b) => {
    if (b.videoCount !== a.videoCount) return b.videoCount - a.videoCount;
    return (b.averageViews ?? -1) - (a.averageViews ?? -1);
  });

  const mostFrequentlyUploaded = rows[0] || null;

  const rowsWithViews = rows.filter((r) => isValidNumber(r.averageViews));
  const sortedByAvgViews = [...rowsWithViews].sort(
    (a, b) => (b.averageViews ?? 0) - (a.averageViews ?? 0)
  );
  const highestPerforming = sortedByAvgViews[0] || null;
  const lowestPerforming =
    sortedByAvgViews.length > 1
      ? sortedByAvgViews[sortedByAvgViews.length - 1]
      : sortedByAvgViews[0] || null;

  // High-engagement categories: engagement rate >= channel average engagement rate
  const overallAvgEngagement = calculateAverage(videos.map((v) => v.engagementRate));
  const highEngagementCategories = rows
    .filter(
      (r) =>
        isValidNumber(r.engagementRate) &&
        overallAvgEngagement !== null &&
        r.engagementRate >= overallAvgEngagement
    )
    .sort((a, b) => (b.engagementRate ?? 0) - (a.engagementRate ?? 0))
    .slice(0, 5);

  // Underserved categories: above overall median views, yet <= 20% of uploads (or <= 2 videos)
  const overallMedianViews = calculateMedian(videos.map((v) => v.views));
  const underservedCategories = rows
    .filter((r) => {
      if (overallMedianViews === null || !isValidNumber(r.averageViews)) return false;
      const isLowVolume = r.videoCount <= 2 || r.percentOfUploads <= 20;
      const outperformsChannel = r.averageViews >= overallMedianViews * 1.1;
      return isLowVolume && outperformsChannel;
    })
    .sort((a, b) => (b.averageViews ?? 0) - (a.averageViews ?? 0))
    .slice(0, 5);

  return {
    rows,
    mostFrequentlyUploaded,
    highestPerforming,
    lowestPerforming,
    highEngagementCategories,
    underservedCategories,
  };
}
