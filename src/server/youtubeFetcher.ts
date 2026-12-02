import type {
  ContentFormat,
  RawChannelData,
  RawVideoRecord,
} from '../types/analytics.ts';
import { parseDurationToSeconds } from '../lib/metrics.ts';
import { isSafeHttpUrl, parseYouTubeChannelUrl } from '../lib/urlParser.ts';

export interface FetchProgressEvent {
  stage: number;
  totalStages: number;
  label: string;
  detail: string;
}

export interface FetchChannelResult {
  ok: boolean;
  code?:
    | 'INVALID_URL'
    | 'CHANNEL_NOT_FOUND'
    | 'PRIVATE_OR_TERMINATED'
    | 'SOURCE_RESTRICTED'
    | 'NETWORK_ERROR'
    | 'NO_PUBLIC_VIDEOS';
  error?: string;
  data?: RawChannelData;
}

const REQUEST_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+667',
};

const FETCH_TIMEOUT_MS = 12000;

async function politeFetchText(url: string): Promise<{
  ok: boolean;
  status: number;
  text: string;
  finalUrl: string;
  restricted?: boolean;
}> {
  // Hard allowlist check to prevent any outbound request to non-YouTube origins
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'www.youtube.com') {
    throw new Error('Blocked outbound request outside https://www.youtube.com allowlist.');
  }

  const res = await fetch(url, {
    method: 'GET',
    headers: REQUEST_HEADERS,
    redirect: 'follow',
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  const finalParsed = new URL(res.url || url);
  if (
    finalParsed.hostname.includes('consent.youtube.com') ||
    finalParsed.hostname.includes('accounts.google.com') ||
    finalParsed.pathname.includes('/sorry/')
  ) {
    return {
      ok: false,
      status: res.status,
      text: '',
      finalUrl: res.url,
      restricted: true,
    };
  }

  const text = await res.text();
  if (
    res.status === 429 ||
    res.status === 403 ||
    text.includes('Our systems have detected unusual traffic') ||
    text.includes('g-recaptcha')
  ) {
    return {
      ok: false,
      status: res.status,
      text: '',
      finalUrl: res.url,
      restricted: true,
    };
  }

  return {
    ok: res.ok,
    status: res.status,
    text,
    finalUrl: res.url,
  };
}

/**
 * Safely extracts a JSON object assigned to a JS variable like `var ytInitialData = {...};`
 * using balanced brace scanning so nested quotes/braces never break parsing.
 */
function extractJsonObject(html: string, marker: string): Record<string, unknown> | null {
  const idx = html.indexOf(marker);
  if (idx === -1) return null;
  const start = html.indexOf('{', idx + marker.length);
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
    } else {
      if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        depth++;
      } else if (ch === '}') {
        depth--;
        if (depth === 0) {
          const jsonStr = html.slice(start, i + 1);
          try {
            return JSON.parse(jsonStr) as Record<string, unknown>;
          } catch {
            return null;
          }
        }
      }
    }
  }
  return null;
}

function parseHumanCount(text: string | null | undefined): number | null {
  if (!text) return null;
  const cleaned = text.replace(/,/g, '').trim();
  const match = cleaned.match(/(\d+(?:\.\d+)?)\s*([KMB])?/i);
  if (!match) return null;
  const base = Number(match[1]);
  if (!Number.isFinite(base)) return null;
  const suffix = (match[2] || '').toUpperCase();
  if (suffix === 'B') return Math.round(base * 1_000_000_000);
  if (suffix === 'M') return Math.round(base * 1_000_000);
  if (suffix === 'K') return Math.round(base * 1_000);
  return Math.round(base);
}

function parseRelativeTimeToIso(text: string | null | undefined, now: Date): string | null {
  if (!text) return null;
  const lower = text.toLowerCase();
  const m = lower.match(/(\d+)\s+(second|minute|hour|day|week|month|year)s?\s+ago/);
  if (!m) {
    // Check if it is already an absolute date like "Nov 12, 2026"
    const direct = new Date(text);
    if (!Number.isNaN(direct.getTime())) return direct.toISOString();
    return null;
  }
  const amount = Number(m[1]);
  const unit = m[2];
  const msMap: Record<string, number> = {
    second: 1000,
    minute: 60 * 1000,
    hour: 3600 * 1000,
    day: 86400 * 1000,
    week: 7 * 86400 * 1000,
    month: 30 * 86400 * 1000,
    year: 365 * 86400 * 1000,
  };
  const offset = (msMap[unit] || 0) * amount;
  return new Date(now.getTime() - offset).toISOString();
}

function getText(obj: unknown): string {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  if (typeof obj === 'object') {
    const rec = obj as Record<string, unknown>;
    if (typeof rec.simpleText === 'string') return rec.simpleText;
    if (Array.isArray(rec.runs)) {
      return rec.runs
        .map((r) => (r && typeof r === 'object' ? String((r as Record<string, unknown>).text || '') : ''))
        .join('');
    }
    if (typeof rec.content === 'string') return rec.content;
  }
  return '';
}

function deepFindByKey(root: unknown, targetKey: string, out: unknown[] = [], maxItems = 80): unknown[] {
  if (!root || typeof root !== 'object' || out.length >= maxItems) return out;
  if (Array.isArray(root)) {
    for (const item of root) {
      deepFindByKey(item, targetKey, out, maxItems);
      if (out.length >= maxItems) break;
    }
    return out;
  }
  const rec = root as Record<string, unknown>;
  if (targetKey in rec && rec[targetKey] !== undefined) {
    out.push(rec[targetKey]);
  }
  for (const val of Object.values(rec)) {
    if (val && typeof val === 'object') {
      deepFindByKey(val, targetKey, out, maxItems);
      if (out.length >= maxItems) break;
    }
  }
  return out;
}

interface ExtractedTabVideos {
  videos: RawVideoRecord[];
  upcomingCount: number;
  activeLiveCount: number;
}

function extractVideosFromTabData(
  ytData: Record<string, unknown>,
  defaultFormat: ContentFormat,
  now: Date
): ExtractedTabVideos {
  const videos: RawVideoRecord[] = [];
  let upcomingCount = 0;
  let activeLiveCount = 0;

  // Standard videoRenderer (used in /videos and /streams)
  const videoRenderers = deepFindByKey(ytData, 'videoRenderer', [], 40) as Record<string, unknown>[];
  for (const vr of videoRenderers) {
    const videoId = typeof vr.videoId === 'string' ? vr.videoId : '';
    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) continue;

    const title = getText(vr.title).trim();
    if (!title) continue;

    // Detect upcoming / active live
    const badges = Array.isArray(vr.badges) ? vr.badges : [];
    const overlays = Array.isArray(vr.thumbnailOverlays) ? vr.thumbnailOverlays : [];
    const badgeText = JSON.stringify(badges).toLowerCase();
    const overlayText = JSON.stringify(overlays).toLowerCase();
    const viewCountText = getText(vr.viewCountText);
    const shortViewText = getText(vr.shortViewCountText);
    const publishedText = getText(vr.publishedTimeText);
    const lengthText = getText(vr.lengthText);

    const isUpcoming =
      Boolean(vr.upcomingEventData) ||
      overlayText.includes('"upcoming"') ||
      badgeText.includes('upcoming') ||
      viewCountText.toLowerCase().includes('waiting');

    const isLiveNow =
      !isUpcoming &&
      (badgeText.includes('live_now') ||
        badgeText.includes('"style":"badge_style_type_live_now"') ||
        overlayText.includes('"style":"live"') ||
        viewCountText.toLowerCase().includes('watching') ||
        shortViewText.toLowerCase().includes('watching'));

    if (isUpcoming) {
      upcomingCount++;
      continue;
    }
    if (isLiveNow) {
      activeLiveCount++;
      continue;
    }

    const durationSeconds = parseDurationToSeconds(lengthText);
    const views = parseHumanCount(viewCountText || shortViewText);
    const publishedAt = parseRelativeTimeToIso(publishedText, now);
    const isStream =
      defaultFormat === 'Livestream' || publishedText.toLowerCase().includes('streamed');
    const format: ContentFormat = isStream
      ? 'Livestream'
      : defaultFormat === 'Short'
        ? 'Short'
        : 'Long-form';

    const thumbs = (vr.thumbnail as Record<string, unknown> | undefined)?.thumbnails as
      | { url?: string }[]
      | undefined;
    const rawThumb = thumbs?.[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    videos.push({
      videoId,
      title,
      url:
        format === 'Short'
          ? `https://www.youtube.com/shorts/${videoId}`
          : `https://www.youtube.com/watch?v=${videoId}`,
      thumbnailUrl: isSafeHttpUrl(rawThumb)
        ? rawThumb
        : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      publishedAt,
      durationSeconds,
      format,
      views,
      likes: null,
      comments: null,
      description: getText(vr.descriptionSnippet) || null,
    });
  }

  // Shorts renderers (shortsLockupViewModel / reelItemRenderer)
  const shortsModels = deepFindByKey(ytData, 'shortsLockupViewModel', [], 30) as Record<string, unknown>[];
  for (const sm of shortsModels) {
    const onTap = sm.onTap as Record<string, unknown> | undefined;
    const innertube = onTap?.innertubeCommand as Record<string, unknown> | undefined;
    const reelEndpoint = innertube?.reelWatchEndpoint as Record<string, unknown> | undefined;
    const videoId = typeof reelEndpoint?.videoId === 'string' ? reelEndpoint.videoId : '';
    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) continue;

    const overlayMeta = sm.overlayMetadata as Record<string, unknown> | undefined;
    const title = getText(overlayMeta?.primaryText).trim() || getText(sm.accessibilityText).trim();
    if (!title) continue;

    const viewsText = getText(overlayMeta?.secondaryText);
    const views = parseHumanCount(viewsText);

    videos.push({
      videoId,
      title,
      url: `https://www.youtube.com/shorts/${videoId}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      publishedAt: null,
      durationSeconds: null,
      format: 'Short',
      views,
      likes: null,
      comments: null,
      description: null,
    });
  }

  const reelRenderers = deepFindByKey(ytData, 'reelItemRenderer', [], 30) as Record<string, unknown>[];
  for (const rr of reelRenderers) {
    const videoId = typeof rr.videoId === 'string' ? rr.videoId : '';
    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) continue;
    const title = getText(rr.headline).trim();
    if (!title) continue;
    const views = parseHumanCount(getText(rr.viewCountText));
    videos.push({
      videoId,
      title,
      url: `https://www.youtube.com/shorts/${videoId}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      publishedAt: null,
      durationSeconds: null,
      format: 'Short',
      views,
      likes: null,
      comments: null,
      description: null,
    });
  }

  return { videos, upcomingCount, activeLiveCount };
}

interface RssVideoEntry {
  videoId: string;
  title: string;
  publishedAt: string | null;
  views: number | null;
  description: string | null;
  url: string;
  thumbnailUrl: string;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

function parseYouTubeRssXml(xml: string): {
  channelName: string | null;
  entries: RssVideoEntry[];
} {
  const channelTitleMatch = xml.match(/<title>([\s\S]*?)<\/title>/);
  const channelName = channelTitleMatch ? decodeXmlEntities(channelTitleMatch[1].trim()) : null;

  const entries: RssVideoEntry[] = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let m: RegExpExecArray | null;

  while ((m = entryRegex.exec(xml)) !== null) {
    const block = m[1];
    const idMatch = block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/);
    const pubMatch = block.match(/<published>([^<]+)<\/published>/);
    const viewsMatch = block.match(/<media:statistics[^>]*views="(\d+)"/);
    const descMatch = block.match(/<media:description>([\s\S]*?)<\/media:description>/);
    const linkMatch = block.match(/<link[^>]*href="([^"]+)"/);

    const videoId = idMatch?.[1]?.trim();
    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) continue;

    entries.push({
      videoId,
      title: titleMatch ? decodeXmlEntities(titleMatch[1].trim()) : '',
      publishedAt: pubMatch ? pubMatch[1].trim() : null,
      views: viewsMatch ? Number(viewsMatch[1]) : null,
      description: descMatch ? decodeXmlEntities(descMatch[1].trim()) : null,
      url: linkMatch?.[1] || `https://www.youtube.com/watch?v=${videoId}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    });
  }

  return { channelName, entries };
}

interface WatchEnrichment {
  publishedAt: string | null;
  durationSeconds: number | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  description: string | null;
  isLiveContent: boolean;
  isUpcoming: boolean;
  isLiveNow: boolean;
  isShort: boolean;
}

async function fetchWatchPageEnrichment(videoId: string): Promise<WatchEnrichment | null> {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
  try {
    const res = await politeFetchText(`https://www.youtube.com/watch?v=${videoId}`);
    if (!res.ok || !res.text) return null;

    const playerResp =
      extractJsonObject(res.text, 'var ytInitialPlayerResponse = ') ||
      extractJsonObject(res.text, 'ytInitialPlayerResponse = ');
    const ytData =
      extractJsonObject(res.text, 'var ytInitialData = ') ||
      extractJsonObject(res.text, 'ytInitialData = ');

    const videoDetails = (playerResp?.videoDetails as Record<string, unknown> | undefined) || {};
    const microformat = (
      (playerResp?.microformat as Record<string, unknown> | undefined)
        ?.playerMicroformatRenderer as Record<string, unknown> | undefined
    ) || {};

    const isUpcoming = Boolean(videoDetails.isUpcoming);
    const isLiveNow = Boolean(videoDetails.isLive);
    const isLiveContent = Boolean(videoDetails.isLiveContent);

    const publishDate =
      (typeof microformat.publishDate === 'string' && microformat.publishDate) ||
      (typeof microformat.uploadDate === 'string' && microformat.uploadDate) ||
      null;

    const durationSeconds =
      typeof videoDetails.lengthSeconds === 'string' && /^\d+$/.test(videoDetails.lengthSeconds)
        ? Number(videoDetails.lengthSeconds)
        : null;

    const views =
      typeof videoDetails.viewCount === 'string' && /^\d+$/.test(videoDetails.viewCount)
        ? Number(videoDetails.viewCount)
        : null;

    const description =
      typeof videoDetails.shortDescription === 'string' && videoDetails.shortDescription.trim()
        ? videoDetails.shortDescription.trim()
        : null;

    // Extract public like count cleanly without fabricating missing/hidden likes
    let likes: number | null = null;
    if (ytData) {
      const likeViewModels = deepFindByKey(ytData, 'likeButtonViewModel', [], 4) as Record<string, unknown>[];
      for (const lvm of likeViewModels) {
        const text = JSON.stringify(lvm);
        const exactMatch = text.match(/"accessibilityText":"(?:like this video along with )?([\d,]+)\s+other people/i);
        if (exactMatch) {
          likes = Number(exactMatch[1].replace(/,/g, ''));
          break;
        }
        const titleMatch = text.match(/"title":"([\d.,]+[KMB]?)"/i);
        if (titleMatch && !/^like$/i.test(titleMatch[1])) {
          likes = parseHumanCount(titleMatch[1]);
          break;
        }
      }
      if (likes === null) {
        const segmented = deepFindByKey(ytData, 'segmentedLikeDislikeButtonViewModel', [], 3);
        const segStr = JSON.stringify(segmented);
        const exactMatch = segStr.match(/([\d,]+)\s+other\s+people/i);
        if (exactMatch) {
          likes = Number(exactMatch[1].replace(/,/g, ''));
        }
      }
    }

    // Extract public comment count (null if comments are disabled or unavailable)
    let comments: number | null = null;
    if (ytData) {
      const commentPanels = deepFindByKey(ytData, 'engagementPanelTitleHeaderRenderer', [], 10) as Record<string, unknown>[];
      for (const panel of commentPanels) {
        const title = getText(panel.title).toLowerCase();
        if (title.includes('comment')) {
          const countText = getText(panel.contextualInfo);
          const parsed = parseHumanCount(countText);
          if (parsed !== null) {
            comments = parsed;
            break;
          }
        }
      }
      if (comments === null) {
        const entryPoints = deepFindByKey(ytData, 'commentsEntryPointHeaderRenderer', [], 3) as Record<string, unknown>[];
        for (const ep of entryPoints) {
          const parsed = parseHumanCount(getText(ep.commentCount));
          if (parsed !== null) {
            comments = parsed;
            break;
          }
        }
      }
    }

    const canonicalShort =
      res.text.includes(`/shorts/${videoId}`) &&
      durationSeconds !== null &&
      durationSeconds <= 61;

    return {
      publishedAt: publishDate ? new Date(publishDate).toISOString() : null,
      durationSeconds,
      views,
      likes,
      comments,
      description,
      isLiveContent,
      isUpcoming,
      isLiveNow,
      isShort: canonicalShort,
    };
  } catch {
    return null;
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIdx = 0;

  async function worker() {
    while (nextIdx < items.length) {
      const idx = nextIdx++;
      results[idx] = await fn(items[idx], idx);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export async function fetchPublicYouTubeChannel(
  rawUrl: string,
  onProgress?: (event: FetchProgressEvent) => void
): Promise<FetchChannelResult> {
  const emit = (stage: number, label: string, detail: string) => {
    onProgress?.({ stage, totalStages: 5, label, detail });
  };

  emit(1, 'Validating URL', 'Checking YouTube channel URL format and identifier...');
  const parsed = parseYouTubeChannelUrl(rawUrl);
  if (!parsed.valid || !parsed.identifier || !parsed.identifierType) {
    return {
      ok: false,
      code: 'INVALID_URL',
      error: parsed.error || 'Invalid YouTube channel URL.',
    };
  }

  // Construct safe canonical base URL strictly on https://www.youtube.com
  let baseChannelUrl = '';
  if (parsed.identifierType === 'handle') {
    baseChannelUrl = `https://www.youtube.com/${encodeURIComponent(parsed.identifier).replace('%40', '@')}`;
  } else if (parsed.identifierType === 'channel_id') {
    baseChannelUrl = `https://www.youtube.com/channel/${encodeURIComponent(parsed.identifier)}`;
  } else if (parsed.identifierType === 'custom') {
    baseChannelUrl = `https://www.youtube.com/c/${encodeURIComponent(parsed.identifier)}`;
  } else {
    baseChannelUrl = `https://www.youtube.com/user/${encodeURIComponent(parsed.identifier)}`;
  }

  const now = new Date();
  const availabilityNotes: string[] = [];
  const limitations: string[] = [
    'Publicly visible channel metadata and recent uploads retrieved without YouTube Data API keys.',
    'Private channel analytics (CTR, impressions, audience retention, watch time, demographics, revenue) are never accessible.',
  ];

  emit(2, 'Fetching channel profile', `Connecting to public channel page (${parsed.identifier})...`);

  let videosPageRes: Awaited<ReturnType<typeof politeFetchText>>;
  try {
    videosPageRes = await politeFetchText(`${baseChannelUrl}/videos`);
  } catch (err) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      error: `Unable to reach YouTube right now (${err instanceof Error ? err.message : 'network timeout'}). You can use the Manual Import fallback below to analyze CSV or pasted channel data immediately.`,
    };
  }

  if (videosPageRes.restricted) {
    return {
      ok: false,
      code: 'SOURCE_RESTRICTED',
      error:
        'YouTube temporarily restricted automated public page retrieval (consent or rate limit). We do not bypass access controls — please use the Manual CSV / Paste Import workflow below.',
    };
  }

  if (videosPageRes.status === 404) {
    return {
      ok: false,
      code: 'CHANNEL_NOT_FOUND',
      error: 'Channel not found (404). Verify that the handle or channel ID exists and is not deleted.',
    };
  }

  const videosYtData =
    extractJsonObject(videosPageRes.text, 'var ytInitialData = ') ||
    extractJsonObject(videosPageRes.text, 'ytInitialData = ');

  // Check for terminated / unavailable channel alerts
  const alerts = videosYtData ? deepFindByKey(videosYtData, 'alertRenderer', [], 5) : [];
  for (const alert of alerts) {
    const msg = getText((alert as Record<string, unknown>).text);
    if (
      /does not exist|has been terminated|not available|closed|removed/i.test(msg)
    ) {
      return {
        ok: false,
        code: 'PRIVATE_OR_TERMINATED',
        error: `YouTube reported: "${msg}".`,
      };
    }
  }

  // Extract channel metadata from ytInitialData
  const metaRenderer = (
    (videosYtData?.metadata as Record<string, unknown> | undefined)
      ?.channelMetadataRenderer as Record<string, unknown> | undefined
  ) || {};

  let channelId: string | null =
    (typeof metaRenderer.externalId === 'string' && metaRenderer.externalId) ||
    (parsed.identifierType === 'channel_id' ? parsed.identifier : null);

  if (!channelId) {
    const idMatch = videosPageRes.text.match(/"channelId":"(UC[A-Za-z0-9_-]{18,30})"/);
    if (idMatch) channelId = idMatch[1];
  }

  let channelName =
    (typeof metaRenderer.title === 'string' && metaRenderer.title.trim()) ||
    parsed.identifier;
  let description =
    (typeof metaRenderer.description === 'string' && metaRenderer.description.trim()) ||
    null;

  const vanityUrl = typeof metaRenderer.vanityChannelUrl === 'string' ? metaRenderer.vanityChannelUrl : '';
  let handle: string | null = parsed.identifierType === 'handle' ? parsed.identifier : null;
  if (!handle && vanityUrl) {
    const hMatch = vanityUrl.match(/\/(@[A-Za-z0-9._-]+)/);
    if (hMatch) handle = hMatch[1];
  }

  const avatarThumbs = (
    (metaRenderer.avatar as Record<string, unknown> | undefined)?.thumbnails as
      | { url?: string }[]
      | undefined
  ) || [];
  const rawAvatar = avatarThumbs[avatarThumbs.length - 1]?.url || null;
  const avatarUrl = rawAvatar && isSafeHttpUrl(rawAvatar) ? rawAvatar : null;

  // Subscriber count, total videos, total views, creation date from header / about metadata
  let subscriberText: string | null = null;
  let subscriberCount: number | null = null;
  let totalVideos: number | null = null;
  let totalViews: number | null = null;
  let createdDate: string | null = null;

  if (videosYtData) {
    // Check c4TabbedHeaderRenderer or pageHeaderViewModel
    const headerMetadata = JSON.stringify(videosYtData.header || {});
    const subMatch = headerMetadata.match(/([\d.,]+\s*[KMB]?\s+subscribers?)/i);
    if (subMatch) {
      subscriberText = subMatch[1];
      subscriberCount = parseHumanCount(subMatch[1]);
    }
    const vidCountMatch = headerMetadata.match(/([\d.,]+\s*[KMB]?\s+videos?)/i);
    if (vidCountMatch) {
      totalVideos = parseHumanCount(vidCountMatch[1]);
    }
  }

  emit(3, 'Retrieving uploads & RSS feed', 'Collecting latest public Videos, Shorts, Streams, and Atom RSS feed...');

  // Fetch Shorts, Streams, About, and Atom RSS feed in parallel with graceful degradation
  const [shortsRes, streamsRes, aboutRes, rssRes] = await Promise.all([
    politeFetchText(`${baseChannelUrl}/shorts`).catch(() => null),
    politeFetchText(`${baseChannelUrl}/streams`).catch(() => null),
    politeFetchText(`${baseChannelUrl}/about`).catch(() => null),
    channelId
      ? politeFetchText(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`).catch(
          () => null
        )
      : Promise.resolve(null),
  ]);

  // Parse About page for total channel views, creation date, and subscriber/video counts if missing
  if (aboutRes?.ok && aboutRes.text) {
    const aboutData =
      extractJsonObject(aboutRes.text, 'var ytInitialData = ') ||
      extractJsonObject(aboutRes.text, 'ytInitialData = ');
    if (aboutData) {
      const aboutModels = deepFindByKey(aboutData, 'aboutChannelViewModel', [], 3) as Record<string, unknown>[];
      for (const am of aboutModels) {
        if (!description && typeof am.description === 'string' && am.description.trim()) {
          description = am.description.trim();
        }
        if (subscriberCount === null && typeof am.subscriberCountText === 'string') {
          subscriberText = am.subscriberCountText;
          subscriberCount = parseHumanCount(am.subscriberCountText);
        }
        if (totalVideos === null && typeof am.videoCountText === 'string') {
          totalVideos = parseHumanCount(am.videoCountText);
        }
        if (totalViews === null && typeof am.viewCountText === 'string') {
          totalViews = parseHumanCount(am.viewCountText);
        }
        if (!createdDate && am.joinedDateText) {
          const jt = getText(am.joinedDateText).replace(/^Joined\s+/i, '').trim();
          if (jt) createdDate = jt;
        }
      }
    }
  }

  // Extract videos from tabs
  const longFormExtracted = videosYtData
    ? extractVideosFromTabData(videosYtData, 'Long-form', now)
    : { videos: [], upcomingCount: 0, activeLiveCount: 0 };

  const shortsData =
    shortsRes?.ok && shortsRes.text
      ? extractJsonObject(shortsRes.text, 'var ytInitialData = ') ||
        extractJsonObject(shortsRes.text, 'ytInitialData = ')
      : null;
  const shortsExtracted = shortsData
    ? extractVideosFromTabData(shortsData, 'Short', now)
    : { videos: [], upcomingCount: 0, activeLiveCount: 0 };

  const streamsData =
    streamsRes?.ok && streamsRes.text
      ? extractJsonObject(streamsRes.text, 'var ytInitialData = ') ||
        extractJsonObject(streamsRes.text, 'ytInitialData = ')
      : null;
  const streamsExtracted = streamsData
    ? extractVideosFromTabData(streamsData, 'Livestream', now)
    : { videos: [], upcomingCount: 0, activeLiveCount: 0 };

  // Parse official public Atom RSS feed (exact ISO dates)
  const rssParsed = rssRes?.ok && rssRes.text ? parseYouTubeRssXml(rssRes.text) : { channelName: null, entries: [] };
  if (rssParsed.channelName && (!channelName || channelName === parsed.identifier)) {
    channelName = rssParsed.channelName;
  }

  const rssById = new Map<string, RssVideoEntry>();
  for (const entry of rssParsed.entries) {
    rssById.set(entry.videoId, entry);
  }

  // Merge all candidates, deduplicating by videoId
  const videoMap = new Map<string, RawVideoRecord>();
  let duplicateCount = 0;

  const mergeVideo = (vid: RawVideoRecord) => {
    const existing = videoMap.get(vid.videoId);
    if (existing) {
      duplicateCount++;
      // Merge richer fields
      if (!existing.publishedAt && vid.publishedAt) existing.publishedAt = vid.publishedAt;
      if (existing.durationSeconds === null && vid.durationSeconds !== null) existing.durationSeconds = vid.durationSeconds;
      if (existing.views === null && vid.views !== null) existing.views = vid.views;
      if (!existing.description && vid.description) existing.description = vid.description;
      if (vid.format === 'Short' || vid.format === 'Livestream') existing.format = vid.format;
      return;
    }
    videoMap.set(vid.videoId, { ...vid });
  };

  for (const v of longFormExtracted.videos) mergeVideo(v);
  for (const v of shortsExtracted.videos) mergeVideo(v);
  for (const v of streamsExtracted.videos) mergeVideo(v);

  // Merge RSS entries (guarantees exact ISO dates for latest 15 uploads)
  for (const entry of rssParsed.entries) {
    const existing = videoMap.get(entry.videoId);
    if (existing) {
      if (entry.publishedAt) existing.publishedAt = entry.publishedAt;
      if (entry.views !== null && existing.views === null) existing.views = entry.views;
      if (entry.description && (!existing.description || entry.description.length > existing.description.length)) {
        existing.description = entry.description;
      }
    } else {
      const isShortUrl = entry.url.includes('/shorts/');
      videoMap.set(entry.videoId, {
        videoId: entry.videoId,
        title: entry.title,
        url: entry.url,
        thumbnailUrl: entry.thumbnailUrl,
        publishedAt: entry.publishedAt,
        durationSeconds: null,
        format: isShortUrl ? 'Short' : 'Long-form',
        views: entry.views,
        likes: null,
        comments: null,
        description: entry.description,
      });
    }
  }

  let candidates = Array.from(videoMap.values());

  // Sort candidates by publishedAt desc (falling back to appearance order) and select up to 24 for enrichment
  candidates.sort((a, b) => {
    const tA = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
    const tB = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
    return tB - tA;
  });

  const toEnrich = candidates.slice(0, 22);

  if (toEnrich.length === 0) {
    return {
      ok: false,
      code: 'NO_PUBLIC_VIDEOS',
      error:
        'No public completed videos were found on this channel, or YouTube returned an empty feed. If this is a valid channel with public uploads, use the Manual CSV / Paste Import fallback.',
    };
  }

  emit(
    4,
    'Extracting engagement & exact dates',
    `Checking public watch metadata for ${toEnrich.length} recent uploads (likes, comments, exact duration)...`
  );

  // Bounded-concurrency watch enrichment (4 parallel requests max)
  const enrichments = await mapWithConcurrency(toEnrich, 4, (v) =>
    fetchWatchPageEnrichment(v.videoId)
  );

  const enrichedVideos: RawVideoRecord[] = toEnrich.map((v, idx) => {
    const enr = enrichments[idx];
    if (!enr) return v;

    let format = v.format;
    if (enr.isLiveContent) format = 'Livestream';
    else if (enr.isShort || v.url.includes('/shorts/')) format = 'Short';

    return {
      ...v,
      publishedAt: enr.publishedAt || v.publishedAt,
      durationSeconds: enr.durationSeconds !== null ? enr.durationSeconds : v.durationSeconds,
      views: enr.views !== null ? enr.views : v.views,
      likes: enr.likes !== null ? enr.likes : v.likes,
      comments: enr.comments !== null ? enr.comments : v.comments,
      description: enr.description || v.description,
      format,
      isUpcoming: enr.isUpcoming,
      isLiveNow: enr.isLiveNow,
    };
  });

  const usedRssOnly = !videosYtData && rssParsed.entries.length > 0;
  availabilityNotes.push(
    usedRssOnly
      ? 'Retrieved via official public YouTube Atom RSS feed.'
      : `Retrieved public channel metadata${rssParsed.entries.length > 0 ? ' + Atom RSS feed' : ''} (${enrichedVideos.length} uploads inspected).`
  );

  emit(5, 'Running local classification & metrics', 'Finalizing report...');

  const data: RawChannelData = {
    channelId,
    name: channelName,
    handle,
    url: baseChannelUrl,
    avatarUrl,
    subscriberCount,
    subscriberText,
    totalViews,
    totalVideos,
    createdDate,
    description,
    source: usedRssOnly ? 'public-youtube-rss' : 'public-youtube-web',
    availabilityNotes,
    limitations,
    rawVideos: enrichedVideos,
    excludedCount: {
      upcoming:
        longFormExtracted.upcomingCount +
        shortsExtracted.upcomingCount +
        streamsExtracted.upcomingCount,
      activeLivestreams:
        longFormExtracted.activeLiveCount +
        shortsExtracted.activeLiveCount +
        streamsExtracted.activeLiveCount,
      duplicates: duplicateCount,
    },
  };

  return { ok: true, data };
}
