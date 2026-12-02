import test from 'node:test';
import assert from 'node:assert/strict';
import { parseYouTubeChannelUrl } from './urlParser';
import {
  calculateAverage,
  calculateEngagementRate,
  calculateMedian,
  calculatePerformanceScore,
  calculateUploadFrequencyPerWeek,
  calculateViewsPerDay,
  classifyPerformance,
  parseDurationToSeconds,
} from './metrics';
import { classifyChannelNiche, classifyVideo, detectContentLanguage } from './classifier';
import { buildKeywordPerformanceHeatmap } from './keywordHeatmap';
import { buildChannelReport } from './analyzer';
import {
  buildExportFilename,
  escapeCsvCell,
  generateLatestVideosCsv,
  parseManualImport,
} from './csvUtils';
import type { RawChannelData } from '../types/analytics';

test('parseYouTubeChannelUrl supports all 5 valid channel URL formats and blocks invalid/malicious URLs', () => {
  const handleRes = parseYouTubeChannelUrl('https://www.youtube.com/@PhysicsWallah');
  assert.equal(handleRes.valid, true);
  assert.equal(handleRes.identifierType, 'handle');
  assert.equal(handleRes.identifier, '@PhysicsWallah');

  const idRes = parseYouTubeChannelUrl('youtube.com/channel/UCX6OQ3DkcsbYNE6H8uQQuVA');
  assert.equal(idRes.valid, true);
  assert.equal(idRes.identifierType, 'channel_id');

  const customRes = parseYouTubeChannelUrl('https://youtube.com/c/Veritasium/videos');
  assert.equal(customRes.valid, true);
  assert.equal(customRes.identifierType, 'custom');
  assert.equal(customRes.tab, 'videos');

  const userRes = parseYouTubeChannelUrl('https://www.youtube.com/user/khanacademy/shorts');
  assert.equal(userRes.valid, true);
  assert.equal(userRes.identifierType, 'user');
  assert.equal(userRes.tab, 'shorts');

  assert.equal(parseYouTubeChannelUrl('javascript:alert(1)').valid, false);
  assert.equal(parseYouTubeChannelUrl('https://example.com/@channel').valid, false);
  assert.equal(parseYouTubeChannelUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ').valid, false);
  assert.equal(parseYouTubeChannelUrl('').valid, false);
});

test('metric formulas respect missing values (never substitute 0), div-by-zero, and performance thresholds', () => {
  assert.equal(calculateAverage([100, null, 200]), 150);
  assert.equal(calculateAverage([null, null]), null);
  assert.equal(calculateMedian([10, 100, 20]), 20);
  assert.equal(calculateMedian([10, 20, 30, 40]), 25);

  // Engagement rate requires views > 0 and both likes & comments available
  assert.equal(calculateEngagementRate(1000, 40, 10), 5);
  assert.equal(calculateEngagementRate(0, 40, 10), null);
  assert.equal(calculateEngagementRate(1000, null, 10), null);
  assert.equal(calculateEngagementRate(1000, 40, null), null);

  // Views per day enforces minimum denominator of 1 day
  assert.equal(calculateViewsPerDay(5000, 0), 5000);
  assert.equal(calculateViewsPerDay(5000, 10), 500);
  assert.equal(calculateViewsPerDay(null, 5), null);

  // Performance score & thresholds
  assert.equal(calculatePerformanceScore(2000, 1000), 200);
  assert.equal(calculatePerformanceScore(2000, 0), null);
  assert.equal(classifyPerformance(200), 'Breakout');
  assert.equal(classifyPerformance(199.99), 'High-performing');
  assert.equal(classifyPerformance(150), 'High-performing');
  assert.equal(classifyPerformance(149.99), 'Normal');
  assert.equal(classifyPerformance(75), 'Normal');
  assert.equal(classifyPerformance(74.99), 'Underperforming');
  assert.equal(classifyPerformance(null), 'Unavailable');

  // Upload frequency
  const freq = calculateUploadFrequencyPerWeek([
    '2026-11-01T00:00:00Z',
    '2026-11-08T00:00:00Z',
    '2026-11-15T00:00:00Z',
  ]);
  assert.equal(freq, 1.5);
  assert.equal(calculateUploadFrequencyPerWeek(['2026-11-01T00:00:00Z']), null);

  // Duration parsing
  assert.equal(parseDurationToSeconds('1:02:05'), 3725);
  assert.equal(parseDurationToSeconds('12:30'), 750);
  assert.equal(parseDurationToSeconds('PT15M20S'), 920);
});

test('classifier detects Education taxonomy (CBSE, Bihar Board, JEE/NEET, subjects, purposes) and Hindi/Hinglish', () => {
  const v1 = classifyVideo(
    'Class 10 CBSE Physics Electricity One-Shot Revision + Top 20 PYQs | Board Exam 2026',
    'Complete NCERT revision and previous year questions',
    true
  );
  assert.ok(v1.educationCategories.includes('Class 10 CBSE'));
  assert.ok(v1.educationCategories.includes('Physics'));
  assert.ok(v1.educationCategories.includes('Board Examination'));
  assert.ok(v1.educationPurposes.includes('One-shot lectures'));
  assert.ok(v1.educationPurposes.includes('Revision'));
  assert.ok(v1.educationPurposes.includes('Previous year questions'));

  const v2 = classifyVideo('Bihar Board Class 12 Chemistry Maha Marathon | VVI Important Questions', null, true);
  assert.ok(v2.educationCategories.includes('Bihar Board Class 12'));
  assert.ok(v2.educationCategories.includes('Chemistry'));
  assert.ok(v2.educationPurposes.includes('Marathon sessions'));
  assert.ok(v2.educationPurposes.includes('Important questions'));

  assert.equal(detectContentLanguage('Board Exam Mein 95% Kaise Kare? Padhai Strategy'), 'Hinglish');
  assert.equal(detectContentLanguage('कक्षा 10 गणित बोर्ड परीक्षा रिवीजन'), 'Hindi');
  assert.equal(detectContentLanguage('Complete Organic Chemistry Lecture'), 'English');
});

test('buildChannelReport excludes upcoming/live, deduplicates, computes keyword performance heatmap & 10 title ideas', () => {
  const raw: RawChannelData = {
    channelId: 'UCtest123456789012345678',
    name: 'Board Exam Academy',
    handle: '@BoardExamAcademy',
    url: 'https://www.youtube.com/@BoardExamAcademy',
    avatarUrl: null,
    subscriberCount: 250000,
    subscriberText: '250K subscribers',
    totalViews: 15000000,
    totalVideos: 320,
    createdDate: 'Jan 10, 2022',
    description: 'Class 10 CBSE and JEE Main Physics, Maths one-shot revision and PYQs.',
    source: 'manual-csv',
    availabilityNotes: [],
    limitations: [],
    rawVideos: [
      {
        videoId: 'vid00000001',
        title: 'Class 10 CBSE Physics One-Shot Revision | Board Exam 2026',
        url: 'https://www.youtube.com/watch?v=vid00000001',
        thumbnailUrl: null,
        publishedAt: '2026-11-30T10:00:00Z',
        durationSeconds: 3600,
        format: 'Long-form',
        views: 120000,
        likes: 6500,
        comments: 420,
      },
      {
        videoId: 'vid00000002',
        title: 'Class 10 CBSE Maths One-Shot Revision | Top 30 PYQs',
        url: 'https://www.youtube.com/watch?v=vid00000002',
        thumbnailUrl: null,
        publishedAt: '2026-11-26T10:00:00Z',
        durationSeconds: 4200,
        format: 'Long-form',
        views: 95000,
        likes: 5100,
        comments: 310,
      },
      {
        videoId: 'vid00000003',
        title: 'Batch Announcement New Foundation Course Update',
        url: 'https://www.youtube.com/watch?v=vid00000003',
        thumbnailUrl: null,
        publishedAt: '2026-11-22T10:00:00Z',
        durationSeconds: 600,
        format: 'Long-form',
        views: 20000,
        likes: null, // hidden likes must remain null
        comments: 80,
      },
      {
        videoId: 'vid00000004',
        title: 'Class 10 CBSE Chemistry Sample Paper Solved',
        url: 'https://www.youtube.com/watch?v=vid00000004',
        thumbnailUrl: null,
        publishedAt: '2026-11-18T10:00:00Z',
        durationSeconds: 2400,
        format: 'Long-form',
        views: 40000,
        likes: 2100,
        comments: 150,
      },
      // Duplicate video should be removed
      {
        videoId: 'vid00000001',
        title: 'Class 10 CBSE Physics One-Shot Revision | Board Exam 2026',
        url: 'https://www.youtube.com/watch?v=vid00000001',
        thumbnailUrl: null,
        publishedAt: '2026-11-30T10:00:00Z',
        durationSeconds: 3600,
        format: 'Long-form',
        views: 120000,
        likes: 6500,
        comments: 420,
      },
      // Upcoming premiere should be excluded
      {
        videoId: 'vid00000099',
        title: 'Upcoming Live Marathon',
        url: 'https://www.youtube.com/watch?v=vid00000099',
        thumbnailUrl: null,
        publishedAt: '2026-12-05T10:00:00Z',
        durationSeconds: null,
        format: 'Livestream',
        views: null,
        likes: null,
        comments: null,
        isUpcoming: true,
      },
    ],
  };

  const report = buildChannelReport(raw, new Date('2026-12-02T10:00:00Z'));
  assert.equal(report.videos.length, 4);
  assert.equal(report.excludedCount.duplicates, 1);
  assert.equal(report.excludedCount.upcoming, 1);
  assert.equal(report.niche.primaryNiche, 'Education');
  assert.equal(report.niche.isEducationChannel, true);

  // Missing likes on vid00000003 keeps engagementRate as null (never 0)
  const batchVid = report.videos.find((v) => v.videoId === 'vid00000003');
  assert.equal(batchVid?.likes, null);
  assert.equal(batchVid?.engagementRate, null);

  // Keyword performance heatmap should extract "one-shot revision" phrase and weight it higher than overall baseline
  const heatmap = buildKeywordPerformanceHeatmap(report.videos);
  assert.equal(heatmap.totalVideosParsed, 4);
  const oneShotPhrase = heatmap.phrases.find((p) => p.term === 'one-shot revision');
  assert.ok(oneShotPhrase, 'Expected "one-shot revision" bigram in heatmap phrases');
  assert.equal(oneShotPhrase.frequency, 2);
  assert.ok((oneShotPhrase.averagePerformanceScore ?? 0) > 130);

  // Subsumption pruning: "class 10 cbse" (freq 3) should prune redundant sub-phrases "class 10" and "10 cbse"
  assert.ok(
    heatmap.phrases.some((p) => p.term === 'class 10 cbse' && p.frequency === 3),
    'Expected full 3-gram "class 10 cbse" in phrases'
  );
  assert.equal(
    heatmap.phrases.some((p) => p.term === 'class 10'),
    false,
    'Expected subsumed 2-gram "class 10" to be pruned'
  );

  // 10 suggested video titles
  assert.equal(report.opportunities.suggestedTitles.length, 10);
});

test('CSV export enforces UTF-8 BOM, formula injection protection, raw numbers, and CSV import validates cleanly', () => {
  assert.equal(escapeCsvCell('=HYPERLINK("http://evil")'), `"'=HYPERLINK(""http://evil"")"`);
  assert.equal(escapeCsvCell('+1+1'), `'+1+1`);
  assert.equal(escapeCsvCell('-cmd'), `'-cmd`);
  assert.equal(escapeCsvCell('@SUM(A1:A2)'), `'@SUM(A1:A2)`);
  assert.equal(escapeCsvCell(1250000), '1250000'); // raw numeric, no "1.25M"
  assert.equal(escapeCsvCell(null), 'N/A');

  const fname = buildExportFilename('Physics Wallah!', undefined, new Date('2026-12-02T00:00:00Z'));
  assert.equal(fname, 'youtube_competitor_physics_wallah_2026-12-02.csv');

  // Parse valid Hindi/Hinglish CSV
  const imported = parseManualImport({
    channelName: 'Study Desk',
    channelUrl: 'https://www.youtube.com/@studydesk',
    csvText: [
      'title,url,published_date,duration,format,views,likes,comments,description',
      '"कक्षा 10 गणित, One-Shot Revision",https://www.youtube.com/watch?v=abc12345678,2026-11-20,35:00,Long-form,50000,3200,N/A,"Hindi & Hinglish"',
    ].join('\n'),
    source: 'manual-csv',
  });
  assert.equal(imported.ok, true);
  assert.equal(imported.data?.rawVideos.length, 1);
  assert.equal(imported.data?.rawVideos[0].comments, null);
  assert.equal(imported.data?.rawVideos[0].views, 50000);

  // Verify BOM & raw numeric in generated CSV
  const report = buildChannelReport(imported.data!, new Date('2026-12-02T00:00:00Z'));
  const csv = generateLatestVideosCsv(report);
  assert.ok(csv.startsWith('\uFEFF'), 'CSV must start with UTF-8 BOM');
  assert.ok(csv.includes('50000'));
  assert.ok(csv.includes('कक्षा 10 गणित'));

  // Invalid CSV input rejected
  const invalid = parseManualImport({
    channelName: 'Broken',
    channelUrl: '',
    csvText: 'not_a_valid_header_only',
    source: 'manual-csv',
  });
  assert.equal(invalid.ok, false);
});
