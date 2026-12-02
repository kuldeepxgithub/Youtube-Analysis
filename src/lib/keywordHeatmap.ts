import type {
  AnalyzedVideo,
  KeywordHeatmapItem,
  KeywordHeatmapSummary,
  KeywordHeatTier,
} from '../types/analytics';
import { calculateAverage, calculateMedian, isValidNumber } from './metrics';

const KEYWORD_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'you', 'are', 'was',
  'were', 'have', 'has', 'had', 'not', 'but', 'all', 'can', 'will', 'just', 'into',
  'about', 'out', 'in', 'on', 'of', 'to', 'by', 'at', 'as', 'is', 'it', 'be', 'or',
  'an', 'if', 'my', 'our', 'we', 'they', 'them', 'their', 'his', 'her', 'its', 'so',
  'up', 'no', 'yes', 'do', 'does', 'did', 'than', 'then', 'too', 'very', 'also',
  'video', 'videos', 'official', 'watch', 'new', 'full',
  // Common Hindi/Hinglish filler words (preserve meaningful Hinglish terms like kaise, padhai, pariksha, etc.)
  'mein', 'me', 'hai', 'hain', 'ka', 'ki', 'ke', 'se', 'ko', 'aur', 'par', 'bhi', 'ye', 'yeh', 'wo', 'woh', 'ke', 'liye',
]);

/**
 * Tokenizes a video title cleanly while preserving Unicode letters (Devanagari/Hindi),
 * numbers paired with units/classes (e.g. "10th", "95%", "2026"), and hyphenated forms like "one-shot".
 */
export function tokenizeTitle(title: string): string[] {
  if (!title) return [];
  const normalized = title
    .replace(/[|•·—–]+/g, ' | ')
    .replace(/[^\p{L}\p{N}%'\-\s|]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return [];
  return normalized
    .split(' ')
    .map((tok) => tok.replace(/^['-]+|['-]+$/g, ''))
    .filter((tok) => tok.length > 0);
}

function isMeaningfulSingleToken(token: string): boolean {
  const lower = token.toLowerCase();
  if (lower === '|') return false;
  if (lower.length < 2) return false;
  if (/^\d+$/.test(lower)) return false; // standalone pure numbers handled inside phrases like "class 10"
  if (KEYWORD_STOP_WORDS.has(lower)) return false;
  return true;
}

function isValidPhraseTokens(tokens: string[]): boolean {
  if (tokens.some((t) => t === '|')) return false;
  const first = tokens[0].toLowerCase();
  const last = tokens[tokens.length - 1].toLowerCase();
  // Avoid phrases starting or ending with pure stop words
  if (KEYWORD_STOP_WORDS.has(first) || KEYWORD_STOP_WORDS.has(last)) return false;
  // At least one token must be a meaningful non-stopword word (length >= 3 or non-numeric)
  return tokens.some((t) => !KEYWORD_STOP_WORDS.has(t.toLowerCase()) && !/^\d+$/.test(t));
}

function classifyHeatTier(avgScore: number | null): KeywordHeatTier {
  if (avgScore === null || !Number.isFinite(avgScore)) return 'Unavailable';
  if (avgScore >= 180) return 'Breakout';
  if (avgScore >= 125) return 'High';
  if (avgScore >= 85) return 'Neutral';
  return 'Low';
}

interface RawBucket {
  displayCounts: Map<string, number>;
  ngramSize: 1 | 2 | 3;
  totalOccurrences: number;
  videoMap: Map<string, AnalyzedVideo>;
}

/**
 * Parses up to the last 20 analyzed video titles to extract single terms (unigrams)
 * and common phrases (bigrams & trigrams), then weights each term against the videos'
 * Performance Scores to power the performance-correlated keyword heatmap.
 */
export function buildKeywordPerformanceHeatmap(videos: AnalyzedVideo[]): KeywordHeatmapSummary {
  const targetVideos = videos.slice(0, 20);
  const scoredVideos = targetVideos.filter((v) => isValidNumber(v.performanceScore));
  const baselinePerformanceScore = calculateAverage(
    scoredVideos.map((v) => v.performanceScore)
  );

  if (targetVideos.length === 0) {
    return {
      totalVideosParsed: 0,
      videosWithScores: 0,
      baselinePerformanceScore: null,
      allTerms: [],
      singleTerms: [],
      phrases: [],
      topCorrelatedTerms: [],
      frequentUnderperformingTerms: [],
    };
  }

  const buckets = new Map<string, RawBucket>();

  const recordTerm = (rawDisplay: string, ngramSize: 1 | 2 | 3, video: AnalyzedVideo) => {
    const key = rawDisplay.toLowerCase();
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        displayCounts: new Map<string, number>(),
        ngramSize,
        totalOccurrences: 0,
        videoMap: new Map<string, AnalyzedVideo>(),
      };
      buckets.set(key, bucket);
    }
    bucket.totalOccurrences += 1;
    bucket.displayCounts.set(rawDisplay, (bucket.displayCounts.get(rawDisplay) || 0) + 1);
    bucket.videoMap.set(video.videoId || `${video.serialNumber}_${video.title}`, video);
  };

  for (const video of targetVideos) {
    const tokens = tokenizeTitle(video.title);

    // 1-grams
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (isMeaningfulSingleToken(t)) {
        recordTerm(t, 1, video);
      }
    }

    // 2-grams (common phrases)
    for (let i = 0; i <= tokens.length - 2; i++) {
      const slice = tokens.slice(i, i + 2);
      if (isValidPhraseTokens(slice)) {
        recordTerm(slice.join(' '), 2, video);
      }
    }

    // 3-grams (multi-word phrases)
    for (let i = 0; i <= tokens.length - 3; i++) {
      const slice = tokens.slice(i, i + 3);
      if (isValidPhraseTokens(slice)) {
        recordTerm(slice.join(' '), 3, video);
      }
    }
  }

  // Minimum frequency threshold: prefer repeated terms (>= 2 videos) when enough videos exist,
  // but gracefully fall back to frequency >= 1 if the channel has very few uploads or very unique titles.
  const allRawEntries = Array.from(buckets.entries());
  const repeatedCount = allRawEntries.filter(([, b]) => b.videoMap.size >= 2).length;
  const minFreq = targetVideos.length >= 4 && repeatedCount >= 6 ? 2 : 1;

  const items: KeywordHeatmapItem[] = [];

  for (const [term, bucket] of allRawEntries) {
    const frequency = bucket.videoMap.size;
    if (frequency < minFreq) continue;

    // Pick most common observed capitalization for display
    let bestDisplay = term;
    let bestDisplayCount = -1;
    for (const [disp, cnt] of bucket.displayCounts.entries()) {
      if (cnt > bestDisplayCount) {
        bestDisplay = disp;
        bestDisplayCount = cnt;
      }
    }

    const matchedList = Array.from(bucket.videoMap.values());
    const avgPerf = calculateAverage(matchedList.map((v) => v.performanceScore));
    const medPerf = calculateMedian(matchedList.map((v) => v.performanceScore));
    const avgViews = calculateAverage(matchedList.map((v) => v.views));
    const performanceLift =
      avgPerf !== null && baselinePerformanceScore !== null
        ? Math.round((avgPerf - baselinePerformanceScore) * 10) / 10
        : null;

    // Weighted impact = frequency * (averagePerformanceScore / 100)
    const weightedImpactScore =
      avgPerf !== null ? Math.round(frequency * (avgPerf / 100) * 100) / 100 : null;

    items.push({
      term,
      displayTerm: bestDisplay,
      ngramSize: bucket.ngramSize,
      frequency,
      totalOccurrences: bucket.totalOccurrences,
      percentOfVideos: Math.round((frequency / targetVideos.length) * 1000) / 10,
      averagePerformanceScore: avgPerf !== null ? Math.round(avgPerf * 10) / 10 : null,
      medianPerformanceScore: medPerf !== null ? Math.round(medPerf * 10) / 10 : null,
      performanceLift,
      weightedImpactScore,
      heatIntensity: 0, // normalized below
      heatTier: classifyHeatTier(avgPerf),
      averageViews: avgViews !== null ? Math.round(avgViews) : null,
      matchedVideos: matchedList
        .sort((a, b) => (b.performanceScore ?? -1) - (a.performanceScore ?? -1))
        .map((v) => ({
          serialNumber: v.serialNumber,
          title: v.title,
          url: v.url,
          views: v.views,
          performanceScore: v.performanceScore !== null ? Math.round(v.performanceScore * 10) / 10 : null,
        })),
    });
  }

  // Normalize heatIntensity (0..100) combining averagePerformanceScore (70%) + frequency weight (30%)
  const maxPerf = Math.max(
    100,
    ...items.map((i) => i.averagePerformanceScore ?? 0)
  );
  const maxFreq = Math.max(1, ...items.map((i) => i.frequency));

  for (const item of items) {
    if (item.averagePerformanceScore === null) {
      item.heatIntensity = Math.round((item.frequency / maxFreq) * 40);
    } else {
      const perfNorm = Math.min(1, item.averagePerformanceScore / maxPerf);
      const freqNorm = item.frequency / maxFreq;
      item.heatIntensity = Math.round((perfNorm * 0.72 + freqNorm * 0.28) * 100);
    }
  }

  // Sort by weightedImpactScore desc, then averagePerformanceScore desc, then frequency desc
  items.sort((a, b) => {
    const wDiff = (b.weightedImpactScore ?? -1) - (a.weightedImpactScore ?? -1);
    if (Math.abs(wDiff) > 0.001) return wDiff;
    const pDiff = (b.averagePerformanceScore ?? -1) - (a.averagePerformanceScore ?? -1);
    if (Math.abs(pDiff) > 0.001) return pDiff;
    return b.frequency - a.frequency;
  });

  // Subsumption pruning for phrases: if a shorter phrase (e.g. "class 10" or "10 cbse")
  // only ever appears inside a longer phrase (e.g. "class 10 cbse") with the exact same frequency,
  // keep the more informative complete phrase and drop the redundant sub-phrase.
  const phraseItemsRaw = items.filter((i) => i.ngramSize >= 2);
  const subsumedPhraseTerms = new Set<string>();
  for (const longer of phraseItemsRaw) {
    if (longer.ngramSize !== 3) continue;
    for (const shorter of phraseItemsRaw) {
      if (shorter.ngramSize !== 2) continue;
      if (shorter.frequency !== longer.frequency) continue;
      if (
        longer.term.startsWith(`${shorter.term} `) ||
        longer.term.endsWith(` ${shorter.term}`)
      ) {
        subsumedPhraseTerms.add(shorter.term);
      }
    }
  }

  const prunedItems = items.filter((i) => !subsumedPhraseTerms.has(i.term));

  const singleTerms = items.filter((i) => i.ngramSize === 1).slice(0, 24);
  const phrases = prunedItems.filter((i) => i.ngramSize >= 2).slice(0, 20);
  const allTerms = prunedItems.slice(0, 36);

  const topCorrelatedTerms = [...prunedItems]
    .filter((i) => i.averagePerformanceScore !== null)
    .sort((a, b) => (b.averagePerformanceScore ?? 0) - (a.averagePerformanceScore ?? 0))
    .slice(0, 8);

  const frequentUnderperformingTerms = [...prunedItems]
    .filter(
      (i) =>
        i.frequency >= 2 &&
        i.averagePerformanceScore !== null &&
        i.averagePerformanceScore < 95
    )
    .sort((a, b) => (a.averagePerformanceScore ?? 999) - (b.averagePerformanceScore ?? 999))
    .slice(0, 6);

  return {
    totalVideosParsed: targetVideos.length,
    videosWithScores: scoredVideos.length,
    baselinePerformanceScore:
      baselinePerformanceScore !== null ? Math.round(baselinePerformanceScore * 10) / 10 : null,
    allTerms,
    singleTerms,
    phrases,
    topCorrelatedTerms,
    frequentUnderperformingTerms,
  };
}
