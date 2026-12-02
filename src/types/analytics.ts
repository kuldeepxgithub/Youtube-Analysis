export type ContentFormat = 'Long-form' | 'Short' | 'Livestream';

export type PerformanceTier =
  | 'Breakout'
  | 'High-performing'
  | 'Normal'
  | 'Underperforming'
  | 'Unavailable';

export type ContentLanguage = 'English' | 'Hindi' | 'Hinglish' | 'Multilingual / Other';

export type DataSourceType =
  | 'public-youtube-web'
  | 'public-youtube-rss'
  | 'manual-csv'
  | 'manual-paste';

export type VideoFilterType = 'all' | 'Long-form' | 'Short' | 'Livestream';

export type SidebarTab =
  | 'overview'
  | 'videos'
  | 'categories'
  | 'strategy'
  | 'opportunities'
  | 'compare'
  | 'saved'
  | 'export'
  | 'workspace';

export interface ParsedYouTubeChannelUrl {
  valid: boolean;
  error?: string;
  originalUrl: string;
  normalizedUrl: string;
  identifierType?: 'handle' | 'channel_id' | 'custom' | 'user';
  identifier?: string;
  tab?: 'featured' | 'videos' | 'shorts' | 'streams' | 'about';
}

export interface RawChannelData {
  channelId: string | null;
  name: string;
  handle: string | null;
  url: string;
  avatarUrl: string | null;
  subscriberCount: number | null;
  subscriberText: string | null;
  totalViews: number | null;
  totalVideos: number | null;
  createdDate: string | null;
  description: string | null;
  source: DataSourceType;
  availabilityNotes: string[];
  limitations: string[];
  rawVideos: RawVideoRecord[];
  excludedCount?: {
    upcoming: number;
    activeLivestreams: number;
    duplicates: number;
  };
}

export interface RawVideoRecord {
  videoId: string;
  title: string;
  url: string;
  thumbnailUrl: string | null;
  publishedAt: string | null; // ISO date string or parseable date
  durationSeconds: number | null;
  format: ContentFormat;
  views: number | null;
  likes: number | null;
  comments: number | null;
  description?: string | null;
  isUpcoming?: boolean;
  isLiveNow?: boolean;
  likesHidden?: boolean;
  commentsDisabled?: boolean;
}

export interface AnalyzedVideo extends RawVideoRecord {
  serialNumber: number;
  daysSincePublication: number | null;
  durationFormatted: string;
  primaryCategory: string;
  secondaryCategory: string | null;
  allCategories: string[];
  educationCategories: string[];
  educationPurposes: string[];
  engagementRate: number | null; // percentage e.g. 4.25
  viewsPerDay: number | null;
  performanceScore: number | null; // percentage e.g. 165.4
  performanceClassification: PerformanceTier;
  comparisonBasis: 'same-format-median' | 'overall-median' | 'unavailable';
  language: ContentLanguage;
}

export interface FormatKPIMetrics {
  format: ContentFormat;
  videoCount: number;
  totalViews: number | null;
  averageViews: number | null;
  medianViews: number | null;
  highestViews: number | null;
  lowestViews: number | null;
  totalLikes: number | null;
  averageLikes: number | null;
  totalComments: number | null;
  averageComments: number | null;
  averageEngagementRate: number | null;
  averageDurationSeconds: number | null;
  uploadFrequencyPerWeek: number | null;
  averageViewsPerDay: number | null;
}

export interface KPISummary {
  totalVideosAnalyzed: number;
  videosWithViews: number;
  videosWithLikes: number;
  videosWithComments: number;
  videosWithEngagement: number;
  totalViews: number | null;
  averageViews: number | null;
  medianViews: number | null;
  highestViews: number | null;
  lowestViews: number | null;
  totalLikes: number | null;
  averageLikes: number | null;
  totalComments: number | null;
  averageComments: number | null;
  averageEngagementRate: number | null;
  averageDurationSeconds: number | null;
  uploadFrequencyPerWeek: number | null;
  averageViewsPerDay: number | null;
  byFormat: Record<ContentFormat, FormatKPIMetrics>;
}

export interface NicheDistributionItem {
  niche: string;
  score: number;
  percentage: number;
}

export interface NicheAnalysis {
  primaryNiche: string;
  secondaryNiches: string[];
  distribution: NicheDistributionItem[];
  topTopics: { topic: string; count: number }[];
  dominantFormat: ContentFormat | 'Mixed';
  contentLanguage: ContentLanguage;
  confidenceLabel: 'High' | 'Medium' | 'Low';
  confidencePercent: number;
  isEducationChannel: boolean;
  educationSummary?: {
    boardsAndExams: { name: string; count: number }[];
    subjects: { name: string; count: number }[];
    purposes: { name: string; count: number }[];
  };
  disclaimer: string;
}

export interface CategoryPerformanceRow {
  category: string;
  videoCount: number;
  percentOfUploads: number;
  totalViews: number | null;
  averageViews: number | null;
  medianViews: number | null;
  averageLikes: number | null;
  averageComments: number | null;
  engagementRate: number | null;
  highestPerformingVideo: {
    title: string;
    url: string;
    views: number | null;
  } | null;
}

export interface CategoryInsights {
  rows: CategoryPerformanceRow[];
  mostFrequentlyUploaded: CategoryPerformanceRow | null;
  highestPerforming: CategoryPerformanceRow | null;
  lowestPerforming: CategoryPerformanceRow | null;
  highEngagementCategories: CategoryPerformanceRow[];
  underservedCategories: CategoryPerformanceRow[];
}

export interface DurationBucketPerformance {
  bucket: string;
  videoCount: number;
  averageViews: number | null;
  medianViews: number | null;
  averageEngagementRate: number | null;
}

export interface RecurringSeries {
  seriesName: string;
  videoCount: number;
  averageViews: number | null;
  sampleTitles: string[];
}

export interface StrategyAnalysis {
  mostSuccessfulTopics: { topic: string; videoCount: number; averageViews: number | null }[];
  frequentKeywords: { keyword: string; count: number; averageViews: number | null }[];
  commonTitlePatterns: { pattern: string; count: number; percent: number; averageViews: number | null }[];
  bestPerformingCategories: CategoryPerformanceRow[];
  durationPerformance: DurationBucketPerformance[];
  bestDurationBucket: DurationBucketPerformance | null;
  uploadFrequencySummary: string;
  bestPerformingFormat: {
    format: ContentFormat;
    averageViews: number | null;
    medianViews: number | null;
    videoCount: number;
  } | null;
  titleSignals: {
    numbersPercent: number;
    urgencyPercent: number;
    emotionalHooksPercent: number;
    examKeywordsPercent: number;
    numbersAvgViews: number | null;
    urgencyAvgViews: number | null;
    emotionalAvgViews: number | null;
    examAvgViews: number | null;
  };
  languageBreakdown: { language: ContentLanguage; count: number; percent: number }[];
  recurringSeries: RecurringSeries[];
  contentDiversity: {
    uniqueCategories: number;
    scorePercent: number;
    label: 'Highly Focused' | 'Balanced' | 'Diverse';
  };
  recentPerformanceTrend: {
    direction: 'Upward' | 'Steady' | 'Downward' | 'Insufficient Data';
    recentHalfMedianViews: number | null;
    earlierHalfMedianViews: number | null;
    percentChange: number | null;
    summary: string;
  };
  recommendations: {
    title: string;
    evidence: string;
    action: string;
  }[];
  privateAnalyticsDisclaimer: string;
}

export interface ContentOpportunityReport {
  highPerformingUnderuploaded: {
    category: string;
    videoCount: number;
    averageViews: number | null;
    medianViews: number | null;
    rationale: string;
  }[];
  highEngagementTopics: {
    category: string;
    videoCount: number;
    engagementRate: number;
    rationale: string;
  }[];
  repeatableFormats: {
    format: string;
    evidence: string;
  }[];
  contentGaps: {
    gap: string;
    rationale: string;
  }[];
  strongTitleStructures: {
    structure: string;
    exampleObserved: string;
    averageViews: number | null;
  }[];
  videoSeriesIdeas: {
    seriesTitle: string;
    basis: string;
  }[];
  recommendedTopicsToTest: {
    topic: string;
    reason: string;
  }[];
  suggestedTitles: {
    index: number;
    title: string;
    patternUsed: string;
    targetCategory: string;
  }[];
  disclaimer: string;
}

export type KeywordHeatTier = 'Breakout' | 'High' | 'Neutral' | 'Low' | 'Unavailable';

export interface KeywordHeatmapItem {
  term: string;
  displayTerm: string;
  ngramSize: 1 | 2 | 3;
  frequency: number; // distinct videos containing term
  totalOccurrences: number;
  percentOfVideos: number;
  averagePerformanceScore: number | null;
  medianPerformanceScore: number | null;
  performanceLift: number | null; // vs baselinePerformanceScore
  weightedImpactScore: number | null; // frequency * (avgScore / 100)
  heatIntensity: number; // 0 to 100 normalized for heatmap shading
  heatTier: KeywordHeatTier;
  averageViews: number | null;
  matchedVideos: {
    serialNumber: number;
    title: string;
    url: string;
    views: number | null;
    performanceScore: number | null;
  }[];
}

export interface KeywordHeatmapSummary {
  totalVideosParsed: number;
  videosWithScores: number;
  baselinePerformanceScore: number | null;
  allTerms: KeywordHeatmapItem[];
  singleTerms: KeywordHeatmapItem[];
  phrases: KeywordHeatmapItem[];
  topCorrelatedTerms: KeywordHeatmapItem[];
  frequentUnderperformingTerms: KeywordHeatmapItem[];
}

export interface ChannelReport {
  id: string;
  analyzedAt: string; // ISO timestamp
  channel: {
    channelId: string | null;
    name: string;
    handle: string | null;
    url: string;
    avatarUrl: string | null;
    subscriberCount: number | null;
    subscriberText: string | null;
    totalViews: number | null;
    totalVideos: number | null;
    createdDate: string | null;
    description: string | null;
  };
  source: DataSourceType;
  availabilityNotes: string[];
  limitations: string[];
  excludedCount: {
    upcoming: number;
    activeLivestreams: number;
    duplicates: number;
  };
  videos: AnalyzedVideo[];
  kpis: KPISummary;
  niche: NicheAnalysis;
  categoryInsights: CategoryInsights;
  strategy: StrategyAnalysis;
  opportunities: ContentOpportunityReport;
  keywordHeatmap: KeywordHeatmapSummary;
}

export interface AnalysisProgress {
  stage: number;
  totalStages: number;
  label: string;
  detail: string;
}
