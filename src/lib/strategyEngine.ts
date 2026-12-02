import type {
  AnalyzedVideo,
  CategoryInsights,
  ContentFormat,
  ContentLanguage,
  ContentOpportunityReport,
  DurationBucketPerformance,
  KPISummary,
  NicheAnalysis,
  RecurringSeries,
  StrategyAnalysis,
} from '../types/analytics';
import {
  calculateAverage,
  calculateMedian,
  formatCompactNumber,
  isValidNumber,
} from './metrics';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'you', 'are', 'was',
  'were', 'have', 'has', 'had', 'not', 'but', 'all', 'can', 'will', 'just', 'into',
  'about', 'out', 'how', 'what', 'why', 'when', 'who', 'where', 'best', 'more', 'most',
  'new', 'full', 'video', 'videos', 'official', 'watch', 'live', 'session', 'part',
  'in', 'on', 'of', 'to', 'by', 'at', 'as', 'is', 'it', 'be', 'or', 'an', 'if', 'my',
  'mein', 'hai', 'hain', 'ka', 'ki', 'ke', 'se', 'ko', 'aur', 'par', 'bhi', 'ek', 'liye',
  'kare', 'karen', 'karo', 'kaise', 'kya', 'ab', 'ye', 'yeh', 'wo', 'woh', 'apne', 'sir',
  'mam', 'maam', '2024', '2025', '2026', '2027',
]);

const URGENCY_REGEX =
  /\b(now|today|urgent|don'?t\s*miss|last\s*chance|final|must\s*watch|before\s*it'?s?\s*too\s*late|deadline|breaking|immediately|alert|abhi|turant|aaj\s*hi|zaroor\s*dekhe|jarur\s*dekhe)\b/i;

const EMOTIONAL_HOOK_REGEX =
  /\b(secret|shocking|truth|exposed|mistake|mistakes|stop\s+doing|never|biggest|insane|unbelievable|regret|changed\s+my|destroyed|guarantee|guaranteed|hack|hacks|mind[\s-]?blowing|powerful|fear|stress|topper|failure|success)\b/i;

const EXAM_KEYWORD_REGEX =
  /\b(exam|board|cbse|bseb|bihar\s*board|ncert|jee|neet|upsc|ssc|cuet|pyq|sample\s*paper|syllabus|date\s*sheet|revision|one[\s-]?shot|marathon|class\s*(9|10|11|12)|score\s*\d+|marks|percentile|topper|important\s*questions?)\b/i;

const NUMBER_IN_TITLE_REGEX = /\b\d+(?:[.,]\d+)?%?\b/;

const TITLE_PATTERNS: { name: string; test: (title: string) => boolean }[] = [
  { name: 'Pipe / Colon Structured ("Topic | Subtitle")', test: (t) => /[|:]/.test(t) },
  { name: 'Numbered / Quantified ("Top 10", "95%+", "In 30 Mins")', test: (t) => NUMBER_IN_TITLE_REGEX.test(t) },
  { name: 'Question-Led ("How…?", "Why…?", "Kya…?")', test: (t) => /\?/.test(t) || /^(how|why|what|when|can|is|kya|kaise)\b/i.test(t.trim()) },
  { name: 'Bracketed / Tagged ("[One Shot]", "(CBSE 2026)")', test: (t) => /[\[\(].+?[\]\)]/.test(t) },
  { name: 'How-To / Action Guide', test: (t) => /\b(how\s+to|step\s+by\s+step|complete\s+guide|roadmap|kaise\s+kare)\b/i.test(t) },
  { name: 'All-Caps Emphasis Word', test: (t) => /\b[A-Z]{4,}\b/.test(t) },
];

const DURATION_BUCKETS: { label: string; min: number; max: number }[] = [
  { label: 'Under 1 min (Shorts range)', min: 0, max: 60 },
  { label: '1–5 min', min: 61, max: 300 },
  { label: '5–15 min', min: 301, max: 900 },
  { label: '15–30 min', min: 901, max: 1800 },
  { label: '30–60 min', min: 1801, max: 3600 },
  { label: '60+ min (Deep-dive / Marathon)', min: 3601, max: Number.POSITIVE_INFINITY },
];

export function buildStrategyAnalysis(
  videos: AnalyzedVideo[],
  kpis: KPISummary,
  niche: NicheAnalysis,
  categoryInsights: CategoryInsights
): StrategyAnalysis {
  const total = videos.length;

  // 1. Most successful topics (from categories)
  const mostSuccessfulTopics = [...categoryInsights.rows]
    .filter((r) => isValidNumber(r.averageViews))
    .sort((a, b) => (b.averageViews ?? 0) - (a.averageViews ?? 0))
    .slice(0, 6)
    .map((r) => ({
      topic: r.category,
      videoCount: r.videoCount,
      averageViews: r.averageViews,
    }));

  // 2. Frequently used title keywords
  const kwStats = new Map<string, { count: number; views: (number | null)[] }>();
  for (const v of videos) {
    const words = v.title
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));

    const uniqueInTitle = Array.from(new Set(words));
    for (const w of uniqueInTitle) {
      const entry = kwStats.get(w) || { count: 0, views: [] };
      entry.count += 1;
      entry.views.push(v.views);
      kwStats.set(w, entry);
    }
  }

  const frequentKeywords = Array.from(kwStats.entries())
    .filter(([, s]) => s.count >= (total >= 5 ? 2 : 1))
    .map(([keyword, s]) => ({
      keyword,
      count: s.count,
      averageViews: calculateAverage(s.views),
    }))
    .sort((a, b) => b.count - a.count || (b.averageViews ?? 0) - (a.averageViews ?? 0))
    .slice(0, 14);

  // 3. Common title patterns
  const commonTitlePatterns = TITLE_PATTERNS.map((p) => {
    const matching = videos.filter((v) => p.test(v.title));
    return {
      pattern: p.name,
      count: matching.length,
      percent: total > 0 ? Math.round((matching.length / total) * 1000) / 10 : 0,
      averageViews: calculateAverage(matching.map((v) => v.views)),
    };
  })
    .filter((p) => p.count > 0)
    .sort((a, b) => b.count - a.count);

  // 4. Best-performing categories
  const bestPerformingCategories = [...categoryInsights.rows]
    .filter((r) => isValidNumber(r.averageViews))
    .sort((a, b) => (b.averageViews ?? 0) - (a.averageViews ?? 0))
    .slice(0, 5);

  // 5. Duration bucket performance
  const durationPerformance: DurationBucketPerformance[] = DURATION_BUCKETS.map((b) => {
    const subset = videos.filter(
      (v) => isValidNumber(v.durationSeconds) && v.durationSeconds >= b.min && v.durationSeconds <= b.max
    );
    return {
      bucket: b.label,
      videoCount: subset.length,
      averageViews: calculateAverage(subset.map((v) => v.views)),
      medianViews: calculateMedian(subset.map((v) => v.views)),
      averageEngagementRate: calculateAverage(subset.map((v) => v.engagementRate)),
    };
  }).filter((b) => b.videoCount > 0);

  const bestDurationBucket =
    [...durationPerformance]
      .filter((b) => isValidNumber(b.averageViews))
      .sort((a, b) => (b.averageViews ?? 0) - (a.averageViews ?? 0))[0] || null;

  // 6. Upload frequency summary
  const uploadFrequencySummary =
    kpis.uploadFrequencyPerWeek !== null
      ? `Publishes approximately ${kpis.uploadFrequencyPerWeek.toFixed(1)} uploads per week across the analyzed ${total} completed videos.`
      : 'Insufficient publication date history to calculate weekly upload cadence.';

  // 7. Best-performing format
  const formatCandidates: {
    format: ContentFormat;
    averageViews: number | null;
    medianViews: number | null;
    videoCount: number;
  }[] = (['Long-form', 'Short', 'Livestream'] as ContentFormat[])
    .map((f) => ({
      format: f,
      averageViews: kpis.byFormat[f].averageViews,
      medianViews: kpis.byFormat[f].medianViews,
      videoCount: kpis.byFormat[f].videoCount,
    }))
    .filter((f) => f.videoCount > 0);

  const bestPerformingFormat =
    [...formatCandidates]
      .filter((f) => isValidNumber(f.medianViews ?? f.averageViews))
      .sort((a, b) => (b.medianViews ?? b.averageViews ?? 0) - (a.medianViews ?? a.averageViews ?? 0))[0] ||
    formatCandidates[0] ||
    null;

  // 8. Title signals
  const withNumbers = videos.filter((v) => NUMBER_IN_TITLE_REGEX.test(v.title));
  const withUrgency = videos.filter((v) => URGENCY_REGEX.test(v.title));
  const withEmotional = videos.filter((v) => EMOTIONAL_HOOK_REGEX.test(v.title));
  const withExam = videos.filter((v) => EXAM_KEYWORD_REGEX.test(v.title));

  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 1000) / 10 : 0);

  const titleSignals = {
    numbersPercent: pct(withNumbers.length),
    urgencyPercent: pct(withUrgency.length),
    emotionalHooksPercent: pct(withEmotional.length),
    examKeywordsPercent: pct(withExam.length),
    numbersAvgViews: calculateAverage(withNumbers.map((v) => v.views)),
    urgencyAvgViews: calculateAverage(withUrgency.map((v) => v.views)),
    emotionalAvgViews: calculateAverage(withEmotional.map((v) => v.views)),
    examAvgViews: calculateAverage(withExam.map((v) => v.views)),
  };

  // 9. Language breakdown
  const langMap = new Map<ContentLanguage, number>();
  for (const v of videos) {
    langMap.set(v.language, (langMap.get(v.language) || 0) + 1);
  }
  const languageBreakdown = Array.from(langMap.entries())
    .map(([language, count]) => ({
      language,
      count,
      percent: pct(count),
    }))
    .sort((a, b) => b.count - a.count);

  // 10. Recurring video series detection
  const recurringSeries = detectRecurringSeries(videos);

  // 11. Content diversity (normalized Shannon entropy over primary categories)
  const primaryCatCounts = new Map<string, number>();
  for (const v of videos) {
    primaryCatCounts.set(v.primaryCategory, (primaryCatCounts.get(v.primaryCategory) || 0) + 1);
  }
  const uniqueCategories = primaryCatCounts.size;
  let diversityScorePercent = 0;
  if (total > 1 && uniqueCategories > 1) {
    let entropy = 0;
    for (const c of primaryCatCounts.values()) {
      const p = c / total;
      entropy -= p * Math.log2(p);
    }
    const maxEntropy = Math.log2(Math.min(total, uniqueCategories));
    diversityScorePercent = maxEntropy > 0 ? Math.round((entropy / maxEntropy) * 100) : 0;
  }
  const diversityLabel: 'Highly Focused' | 'Balanced' | 'Diverse' =
    uniqueCategories <= 2 || diversityScorePercent < 45
      ? 'Highly Focused'
      : diversityScorePercent < 78
        ? 'Balanced'
        : 'Diverse';

  // 12. Recent performance trend (newer half vs older half, since videos are sorted newest-to-oldest)
  const videosWithViews = videos.filter((v) => isValidNumber(v.views));
  let recentPerformanceTrend: StrategyAnalysis['recentPerformanceTrend'] = {
    direction: 'Insufficient Data',
    recentHalfMedianViews: null,
    earlierHalfMedianViews: null,
    percentChange: null,
    summary: 'At least 4 uploads with available view counts are required to evaluate a recent view trend.',
  };

  if (videosWithViews.length >= 4) {
    const mid = Math.floor(videosWithViews.length / 2);
    const recentHalf = videosWithViews.slice(0, mid);
    const earlierHalf = videosWithViews.slice(mid);
    const recentMed = calculateMedian(recentHalf.map((v) => v.views));
    const earlierMed = calculateMedian(earlierHalf.map((v) => v.views));

    if (recentMed !== null && earlierMed !== null && earlierMed > 0) {
      const pctChange = Math.round(((recentMed - earlierMed) / earlierMed) * 1000) / 10;
      const direction =
        pctChange >= 12 ? 'Upward' : pctChange <= -12 ? 'Downward' : 'Steady';
      recentPerformanceTrend = {
        direction,
        recentHalfMedianViews: recentMed,
        earlierHalfMedianViews: earlierMed,
        percentChange: pctChange,
        summary:
          direction === 'Upward'
            ? `Median views on the ${recentHalf.length} newest uploads (${formatCompactNumber(recentMed)}) are ${pctChange}% higher than the prior ${earlierHalf.length} uploads (${formatCompactNumber(earlierMed)}).`
            : direction === 'Downward'
              ? `Median views on the ${recentHalf.length} newest uploads (${formatCompactNumber(recentMed)}) are ${Math.abs(pctChange)}% lower than the prior ${earlierHalf.length} uploads (${formatCompactNumber(earlierMed)}); note newer videos have had fewer days to accumulate views.`
              : `Median views remain steady between the newest ${recentHalf.length} uploads (${formatCompactNumber(recentMed)}) and earlier ${earlierHalf.length} uploads (${formatCompactNumber(earlierMed)}).`,
      };
    }
  }

  // 13. Evidence-based practical recommendations
  const recommendations: StrategyAnalysis['recommendations'] = [];

  if (bestPerformingCategories[0]) {
    const topCat = bestPerformingCategories[0];
    recommendations.push({
      title: `Prioritize "${topCat.category}" themes`,
      evidence: `Averaged ${formatCompactNumber(topCat.averageViews)} views across ${topCat.videoCount} upload${topCat.videoCount === 1 ? '' : 's'} (${topCat.percentOfUploads}% of analyzed uploads).`,
      action: `Study the pacing, framing, and topic scope of "${topCat.highestPerformingVideo?.title || topCat.category}" and test a distinct angle in this category.`,
    });
  }

  if (bestDurationBucket) {
    recommendations.push({
      title: `Align runtime with the ${bestDurationBucket.bucket} sweet spot`,
      evidence: `${bestDurationBucket.videoCount} upload${bestDurationBucket.videoCount === 1 ? '' : 's'} in this duration band achieved ${formatCompactNumber(bestDurationBucket.averageViews)} average views.`,
      action: `Match content depth to this runtime band rather than padding or rushing scripts.`,
    });
  }

  if (kpis.byFormat['Long-form'].videoCount > 0 && kpis.byFormat['Short'].videoCount > 0) {
    const lfMed = kpis.byFormat['Long-form'].medianViews;
    const shMed = kpis.byFormat['Short'].medianViews;
    recommendations.push({
      title: 'Separate Long-form and Shorts strategy goals',
      evidence: `Long-form (${kpis.byFormat['Long-form'].videoCount} videos) median: ${formatCompactNumber(lfMed)} views; Shorts (${kpis.byFormat['Short'].videoCount} videos) median: ${formatCompactNumber(shMed)} views.`,
      action: 'Use Shorts for top-of-funnel discovery and repurpose high-performing Long-form topics into tightly edited Shorts.',
    });
  }

  if (titleSignals.numbersPercent >= 35 || (titleSignals.numbersAvgViews && kpis.averageViews && titleSignals.numbersAvgViews > kpis.averageViews)) {
    recommendations.push({
      title: 'Use concrete numbers and clear structure in titles',
      evidence: `${titleSignals.numbersPercent}% of analyzed titles contain specific numbers (averaging ${formatCompactNumber(titleSignals.numbersAvgViews)} views).`,
      action: 'Pair quantified promises (e.g., number of questions, timeframe, or score target) with clear topic identifiers.',
    });
  }

  if (categoryInsights.underservedCategories.length > 0) {
    const gapCat = categoryInsights.underservedCategories[0];
    recommendations.push({
      title: `Explore underserved topic "${gapCat.category}"`,
      evidence: `Only ${gapCat.videoCount} upload${gapCat.videoCount === 1 ? '' : 's'} in the recent batch, yet averaged ${formatCompactNumber(gapCat.averageViews)} views.`,
      action: 'Test a focused 2–3 video mini-series in this area to validate whether demand holds consistently.',
    });
  }

  if (recommendations.length === 0) {
    recommendations.push({
      title: 'Expand sample size for stronger pattern confidence',
      evidence: `Currently analyzing ${total} completed upload${total === 1 ? '' : 's'} in the ${niche.primaryNiche} niche.`,
      action: 'Import or analyze up to 20 completed uploads with view, like, and comment counts to unlock deeper format and duration comparisons.',
    });
  }

  return {
    mostSuccessfulTopics,
    frequentKeywords,
    commonTitlePatterns,
    bestPerformingCategories,
    durationPerformance,
    bestDurationBucket,
    uploadFrequencySummary,
    bestPerformingFormat,
    titleSignals,
    languageBreakdown,
    recurringSeries,
    contentDiversity: {
      uniqueCategories,
      scorePercent: diversityScorePercent,
      label: diversityLabel,
    },
    recentPerformanceTrend,
    recommendations,
    privateAnalyticsDisclaimer:
      'Strategy insights are derived solely from publicly visible metadata and calculated metrics. Private YouTube Studio analytics — including CTR, impressions, audience retention, watch time, demographics, and revenue — are not accessible and are never estimated.',
  };
}

function detectRecurringSeries(videos: AnalyzedVideo[]): RecurringSeries[] {
  const groups = new Map<string, AnalyzedVideo[]>();

  for (const v of videos) {
    // Check explicit bracketed tag or pipe/colon prefix or Part/Lecture/Episode pattern
    let key: string | null = null;

    const bracketMatch = v.title.match(/[\[\(]([^\]\)]{3,32})[\]\)]/);
    if (bracketMatch) {
      key = bracketMatch[1].trim();
    } else if (v.title.includes('|')) {
      const parts = v.title.split('|').map((s) => s.trim()).filter(Boolean);
      const candidate = parts[parts.length - 1];
      if (candidate && candidate.length >= 4 && candidate.length <= 36) {
        key = candidate;
      }
    } else if (v.title.includes(':')) {
      const prefix = v.title.split(':')[0].trim();
      if (prefix.length >= 4 && prefix.length <= 36) {
        key = prefix;
      }
    } else {
      const seriesStem = v.title.match(/^(.{4,32}?)\s*(?:part|ep\.?|episode|lecture|day|class|chapter)\s*#?\d+/i);
      if (seriesStem) {
        key = seriesStem[1].trim();
      }
    }

    if (key) {
      const normKey = key.toLowerCase().replace(/\s+/g, ' ');
      const existing = groups.get(normKey) || [];
      existing.push(v);
      groups.set(normKey, existing);
    }
  }

  const result: RecurringSeries[] = [];
  for (const [, list] of groups.entries()) {
    if (list.length >= 2) {
      // Recover nicest display casing from first video
      const firstTitle = list[0].title;
      const bracketMatch = firstTitle.match(/[\[\(]([^\]\)]{3,32})[\]\)]/);
      let displayName = list[0].primaryCategory;
      if (bracketMatch) {
        displayName = bracketMatch[1].trim();
      } else if (firstTitle.includes('|')) {
        const parts = firstTitle.split('|').map((s) => s.trim()).filter(Boolean);
        displayName = parts[parts.length - 1];
      } else if (firstTitle.includes(':')) {
        displayName = firstTitle.split(':')[0].trim();
      } else {
        const stem = firstTitle.match(/^(.{4,32}?)\s*(?:part|ep\.?|episode|lecture|day|class|chapter)\s*#?\d+/i);
        if (stem) displayName = stem[1].trim();
      }

      result.push({
        seriesName: displayName,
        videoCount: list.length,
        averageViews: calculateAverage(list.map((v) => v.views)),
        sampleTitles: list.slice(0, 3).map((v) => v.title),
      });
    }
  }

  return result.sort((a, b) => b.videoCount - a.videoCount || (b.averageViews ?? 0) - (a.averageViews ?? 0)).slice(0, 6);
}

const EDUCATION_CORE_PURPOSES = [
  'One-shot lectures',
  'Previous year questions',
  'Sample papers',
  'Revision',
  'Important questions',
  'Numerical practice',
  'Exam strategy',
  'Marathon sessions',
  'Doubt-solving sessions',
];

export function buildContentOpportunities(
  videos: AnalyzedVideo[],
  kpis: KPISummary,
  niche: NicheAnalysis,
  categoryInsights: CategoryInsights,
  strategy: StrategyAnalysis
): ContentOpportunityReport {
  // 1. High-performing topics with fewer uploads
  const highPerformingUnderuploaded = categoryInsights.underservedCategories.map((c) => ({
    category: c.category,
    videoCount: c.videoCount,
    averageViews: c.averageViews,
    medianViews: c.medianViews,
    rationale: `Only ${c.videoCount} upload${c.videoCount === 1 ? '' : 's'} (${c.percentOfUploads}% of batch), yet averaged ${formatCompactNumber(c.averageViews)} views compared to channel median ${formatCompactNumber(kpis.medianViews)}.`,
  }));

  // 2. Topics with comparatively high engagement
  const highEngagementTopics = categoryInsights.highEngagementCategories
    .filter((c) => isValidNumber(c.engagementRate))
    .map((c) => ({
      category: c.category,
      videoCount: c.videoCount,
      engagementRate: c.engagementRate as number,
      rationale: `${(c.engagementRate as number).toFixed(2)}% avg engagement across ${c.videoCount} upload${c.videoCount === 1 ? '' : 's'} (channel avg: ${kpis.averageEngagementRate !== null ? `${kpis.averageEngagementRate.toFixed(2)}%` : 'N/A'}).`,
    }));

  // 3. Repeatable video formats
  const repeatableFormats: { format: string; evidence: string }[] = [];
  if (strategy.bestPerformingFormat) {
    repeatableFormats.push({
      format: `${strategy.bestPerformingFormat.format} uploads${strategy.bestDurationBucket ? ` (${strategy.bestDurationBucket.bucket})` : ''}`,
      evidence: `${strategy.bestPerformingFormat.videoCount} uploads with ${formatCompactNumber(strategy.bestPerformingFormat.medianViews ?? strategy.bestPerformingFormat.averageViews)} median views.`,
    });
  }
  for (const s of strategy.recurringSeries.slice(0, 3)) {
    repeatableFormats.push({
      format: `Recurring series: "${s.seriesName}"`,
      evidence: `Repeated ${s.videoCount} times in recent uploads averaging ${formatCompactNumber(s.averageViews)} views.`,
    });
  }
  if (repeatableFormats.length === 0 && videos.length > 0) {
    repeatableFormats.push({
      format: `${niche.dominantFormat} format`,
      evidence: `Represents the channel's primary upload cadence across ${videos.length} analyzed videos.`,
    });
  }

  // 4. Potential content gaps
  const contentGaps: { gap: string; rationale: string }[] = [];
  const presentCategories = new Set(categoryInsights.rows.map((r) => r.category));

  if (niche.isEducationChannel) {
    for (const purpose of EDUCATION_CORE_PURPOSES) {
      if (!presentCategories.has(purpose)) {
        contentGaps.push({
          gap: purpose,
          rationale: `Not represented among the latest ${videos.length} analyzed educational uploads; common high-intent search format for students.`,
        });
      }
    }
  } else {
    if (kpis.byFormat['Short'].videoCount === 0 && kpis.byFormat['Long-form'].videoCount >= 3) {
      contentGaps.push({
        gap: 'Short-form discovery clips (YouTube Shorts)',
        rationale: 'No Shorts detected in the recent batch; short clips summarizing top Long-form insights are currently untapped.',
      });
    }
    if (kpis.byFormat['Livestream'].videoCount === 0 && videos.length >= 5) {
      contentGaps.push({
        gap: 'Interactive Live Q&A / Community sessions',
        rationale: 'No completed livestreams in recent uploads; live sessions can deepen audience interaction on high-engagement topics.',
      });
    }
    if (!strategy.commonTitlePatterns.some((p) => p.pattern.startsWith('Question-Led'))) {
      contentGaps.push({
        gap: 'Search-intent question-led explainers',
        rationale: 'Few question-led titles observed; addressing specific viewer questions directly can capture search discovery.',
      });
    }
  }
  if (contentGaps.length === 0) {
    contentGaps.push({
      gap: 'Deep-dive follow-ups on breakout uploads',
      rationale: 'Top-performing single uploads can be expanded into multi-part follow-ups or companion quick-reference summaries.',
    });
  }

  // 5. Strong title structures
  const strongTitleStructures = [...strategy.commonTitlePatterns]
    .sort((a, b) => (b.averageViews ?? 0) - (a.averageViews ?? 0))
    .slice(0, 4)
    .map((p) => {
      const sample =
        videos.find((v) => {
          const def = TITLE_PATTERNS.find((tp) => tp.name === p.pattern);
          return def ? def.test(v.title) : false;
        })?.title || videos[0]?.title || '';
      return {
        structure: p.pattern,
        exampleObserved: sample,
        averageViews: p.averageViews,
      };
    });

  // 6. Potential video series ideas
  const topCats = categoryInsights.rows.slice(0, 4).map((r) => r.category);
  const topKws = strategy.frequentKeywords.slice(0, 5).map((k) => capitalize(k.keyword));
  const primarySubject = topCats[0] || niche.primaryNiche;
  const secondarySubject = topCats[1] || topKws[0] || niche.primaryNiche;

  const videoSeriesIdeas: { seriesTitle: string; basis: string }[] = niche.isEducationChannel
    ? [
        {
          seriesTitle: `Complete ${primarySubject} One-Shot Revision Series`,
          basis: `Builds on strong audience demand observed in "${primarySubject}" uploads.`,
        },
        {
          seriesTitle: `Top 25 Previous Year Questions (PYQs) — ${secondarySubject} Weekly Sprint`,
          basis: 'Combines quantified numbered titles with exam-focused problem solving.',
        },
        {
          seriesTitle: `Common Exam Mistakes & Paper Presentation Clinics`,
          basis: 'Addresses high-engagement practical exam strategy demand without duplicating standard lectures.',
        },
        {
          seriesTitle: `60-Second Formula & Concept Rapid Shorts`,
          basis: 'Repurposes high-performing long-form concepts into repeatable short-form discovery loops.',
        },
      ]
    : [
        {
          seriesTitle: `${primarySubject} Deep-Dive Case Studies`,
          basis: `Anchors on the highest-signal category ("${primarySubject}") identified in recent uploads.`,
        },
        {
          seriesTitle: `Beginner-to-Pro ${secondarySubject} Playbook (Multi-Part)`,
          basis: 'Creates a predictable recurring series structure to encourage multi-video sessions.',
        },
        {
          seriesTitle: `Weekly ${niche.primaryNiche} Breakdown & Myths Debunked`,
          basis: 'Leverages curiosity and clear framing observed among above-median videos.',
        },
      ];

  // 7. Recommended topics to test
  const recommendedTopicsToTest = [
    ...highPerformingUnderuploaded.slice(0, 2).map((u) => ({
      topic: u.category,
      reason: `Outperformed channel median with only ${u.videoCount} recent upload${u.videoCount === 1 ? '' : 's'}.`,
    })),
    ...highEngagementTopics.slice(0, 2).map((e) => ({
      topic: `${e.category} (Community Q&A / Deep-dive)`,
      reason: `Generated ${e.engagementRate.toFixed(2)}% engagement rate, signaling strong audience response.`,
    })),
    ...contentGaps.slice(0, 2).map((g) => ({
      topic: g.gap,
      reason: g.rationale,
    })),
  ].slice(0, 6);

  // 8. Ten suggested video titles based strictly on observed patterns & topics
  const suggestedTitles = generateTenSuggestedTitles(
    niche,
    categoryInsights,
    strategy,
    videos
  );

  return {
    highPerformingUnderuploaded,
    highEngagementTopics,
    repeatableFormats,
    contentGaps: contentGaps.slice(0, 5),
    strongTitleStructures,
    videoSeriesIdeas,
    recommendedTopicsToTest,
    suggestedTitles,
    disclaimer:
      'Opportunities and suggested titles are pattern-based hypotheses derived from the analyzed competitor uploads. Competitor performance is never a guaranteed outcome and should be validated through controlled testing.',
  };
}

function generateTenSuggestedTitles(
  niche: NicheAnalysis,
  categoryInsights: CategoryInsights,
  strategy: StrategyAnalysis,
  videos: AnalyzedVideo[]
): ContentOpportunityReport['suggestedTitles'] {
  const topCategories = categoryInsights.rows.map((r) => r.category);
  const c1 = topCategories[0] || niche.primaryNiche;
  const c2 = topCategories[1] || c1;
  const c3 = topCategories[2] || c1;
  const kw1 = capitalize(strategy.frequentKeywords[0]?.keyword || c1);
  const kw2 = capitalize(strategy.frequentKeywords[1]?.keyword || c2);
  const kw3 = capitalize(strategy.frequentKeywords[2]?.keyword || c3);
  const isHinglish = niche.contentLanguage === 'Hinglish' || niche.contentLanguage === 'Hindi';
  const year = new Date().getFullYear();

  const templates: { title: string; patternUsed: string; targetCategory: string }[] = niche.isEducationChannel
    ? [
        {
          title: isHinglish
            ? `${c1} Complete One-Shot Revision | ${kw1} Full Chapter in 1 Video (${year})`
            : `${c1} Complete One-Shot Revision | ${kw1} Full Chapter Explained (${year})`,
          patternUsed: 'Pipe Structured + Bracketed Year',
          targetCategory: c1,
        },
        {
          title: `Top 25 Most Important Previous Year Questions (PYQs) — ${c2} Board Exam`,
          patternUsed: 'Quantified Numbered List + Exam Keyword',
          targetCategory: c2,
        },
        {
          title: isHinglish
            ? `${kw1} Mein 95%+ Score Kaise Kare? Practical 30-Day Study Roadmap`
            : `How to Score 95%+ in ${kw1}: Practical 30-Day Study Roadmap`,
          patternUsed: 'Question-Led + Score Target',
          targetCategory: 'Exam strategy',
        },
        {
          title: `5 Biggest Mistakes Students Make in ${c1} Numericals (And How to Fix Them)`,
          patternUsed: 'Numbered Pain-Point + Practical Fix',
          targetCategory: 'Numerical practice',
        },
        {
          title: `${c2} Latest Sample Paper Solved Step-by-Step | Full Marking Scheme Analysis`,
          patternUsed: 'Pipe Structured + Step-by-Step Guide',
          targetCategory: 'Sample papers',
        },
        {
          title: `${kw2} Rapid Formula Sheet & Mind Map — Revise Entire Syllabus in 20 Minutes`,
          patternUsed: 'Time-Bound Promise + Revision Format',
          targetCategory: 'Revision',
        },
        {
          title: `Maha Marathon: ${c1} & ${c2} High-Weightage Chapters | Non-Stop Practice`,
          patternUsed: 'Event/Marathon Framing + Pipe Split',
          targetCategory: 'Marathon sessions',
        },
        {
          title: isHinglish
            ? `${c3} Important Questions Jo Har Saal Aate Hain | Verified PYQ Breakdown`
            : `Most Repeated ${c3} Questions Explained | Verified Past-Year Breakdown`,
          patternUsed: 'Evidence Hook + Exam Relevance',
          targetCategory: 'Important questions',
        },
        {
          title: `Case-Based & Assertion-Reason Practice Session for ${kw1} [${year} Pattern]`,
          patternUsed: 'Bracketed Tag + Specific Exam Format',
          targetCategory: c1,
        },
        {
          title: `Live Doubt-Solving & Paper Presentation Clinic: How Toppers Write ${c2} Answers`,
          patternUsed: 'Colon Split + Authority Angle',
          targetCategory: 'Doubt-solving sessions',
        },
      ]
    : [
        {
          title: `${c1} Complete Guide (${year}) | Everything You Need to Know About ${kw1}`,
          patternUsed: 'Pipe Structured + Bracketed Year',
          targetCategory: c1,
        },
        {
          title: `7 Proven ${c1} Strategies That Actually Work — Backed by Real Examples`,
          patternUsed: 'Numbered List + Evidence Framing',
          targetCategory: c1,
        },
        {
          title: `Why Most People Struggle With ${kw1} (And a Simpler Way to Approach ${c2})`,
          patternUsed: 'Question/Contrast Hook + Parenthetical Twist',
          targetCategory: c2,
        },
        {
          title: `${kw1} vs ${kw2}: Honest Breakdown After Real-World Testing`,
          patternUsed: 'Comparison Colon Split',
          targetCategory: c2,
        },
        {
          title: `5 Mistakes to Avoid in ${c1} Before You Start [${year} Checklist]`,
          patternUsed: 'Numbered Mistake Avoidance + Bracket Tag',
          targetCategory: c1,
        },
        {
          title: `How to Master ${kw2} Step-by-Step in Under 15 Minutes`,
          patternUsed: 'How-To + Time-Bound Promise',
          targetCategory: c2,
        },
        {
          title: `The Real Story Behind ${kw3} | Deep-Dive Analysis for ${niche.primaryNiche}`,
          patternUsed: 'Narrative Hook + Pipe Subtitle',
          targetCategory: c3,
        },
        {
          title: `I Tested 3 Different ${c1} Approaches — Here Is What Actually Delivered`,
          patternUsed: 'First-Person Experiment + Quantified Hook',
          targetCategory: c1,
        },
        {
          title: isHinglish
            ? `${kw1} Shuru Kaise Kare? Beginner-to-Pro Complete ${c2} Roadmap`
            : `Beginner-to-Pro ${c2} Roadmap: Where to Focus First in ${year}`,
          patternUsed: 'Roadmap Structure + Audience Framing',
          targetCategory: c2,
        },
        {
          title: `Answering Your Top 10 Questions on ${c1} & ${kw1} [Community Q&A]`,
          patternUsed: 'Quantified Q&A + Bracketed Series Tag',
          targetCategory: c1,
        },
      ];

  // Avoid duplicating an exact existing competitor title
  const existingTitles = new Set(videos.map((v) => v.title.trim().toLowerCase()));
  return templates.map((item, idx) => ({
    index: idx + 1,
    title: existingTitles.has(item.title.toLowerCase()) ? `${item.title} (Fresh Angle)` : item.title,
    patternUsed: item.patternUsed,
    targetCategory: item.targetCategory,
  }));
}

function capitalize(word: string): string {
  if (!word) return '';
  return word.charAt(0).toUpperCase() + word.slice(1);
}
