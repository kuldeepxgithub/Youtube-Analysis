import type { ParsedYouTubeChannelUrl } from '../types/analytics';

const ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
]);

const CHANNEL_TABS = new Set(['featured', 'videos', 'shorts', 'streams', 'live', 'about']);

/**
 * Validates and normalizes supported YouTube channel URL formats:
 * - youtube.com/@channelname
 * - youtube.com/channel/CHANNEL_ID
 * - youtube.com/c/channelname
 * - youtube.com/user/channelname
 * - Channel video, Shorts, and Streams tab URLs
 */
export function parseYouTubeChannelUrl(rawInput: string): ParsedYouTubeChannelUrl {
  const trimmed = (rawInput || '').trim();

  if (!trimmed) {
    return {
      valid: false,
      error: 'Please enter a YouTube channel URL.',
      originalUrl: rawInput,
      normalizedUrl: '',
    };
  }

  // Block dangerous schemes before normalizing
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return {
      valid: false,
      error: 'Unsupported URL scheme. Enter a valid https://youtube.com channel URL.',
      originalUrl: rawInput,
      normalizedUrl: '',
    };
  }

  // Allow users to paste "youtube.com/@handle" without protocol
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    return {
      valid: false,
      error: 'Invalid URL syntax. Example: https://www.youtube.com/@channelname',
      originalUrl: rawInput,
      normalizedUrl: '',
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      valid: false,
      error: 'Only http:// and https:// YouTube URLs are supported.',
      originalUrl: rawInput,
      normalizedUrl: '',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) {
    return {
      valid: false,
      error: 'URL must be a YouTube channel link (youtube.com/@handle, /channel/ID, /c/name, or /user/name).',
      originalUrl: rawInput,
      normalizedUrl: '',
    };
  }

  // Reject single video watch URLs with a helpful hint
  const segments = parsed.pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length === 0) {
    return {
      valid: false,
      error: 'Please paste a specific YouTube channel URL rather than the YouTube homepage.',
      originalUrl: rawInput,
      normalizedUrl: '',
    };
  }

  const first = segments[0];
  const firstLower = first.toLowerCase();

  if (firstLower === 'watch' || firstLower === 'shorts' || firstLower === 'playlist' || firstLower === 'results') {
    return {
      valid: false,
      error: 'That looks like a video or search URL. Please paste the channel URL (e.g., youtube.com/@channelname).',
      originalUrl: rawInput,
      normalizedUrl: '',
    };
  }

  // Format 1: /@handle[/tab]
  if (first.startsWith('@')) {
    const handle = decodeURIComponent(first);
    if (!/^@[A-Za-z0-9._-]{2,100}$/.test(handle)) {
      return {
        valid: false,
        error: 'The channel handle contains invalid characters.',
        originalUrl: rawInput,
        normalizedUrl: '',
      };
    }
    const rawTab = segments[1]?.toLowerCase();
    const tab = normalizeTab(rawTab);
    return {
      valid: true,
      originalUrl: rawInput,
      normalizedUrl: `https://www.youtube.com/${handle}`,
      identifierType: 'handle',
      identifier: handle,
      tab,
    };
  }

  // Format 2: /channel/UC...[/tab]
  if (firstLower === 'channel') {
    const channelId = segments[1] ? decodeURIComponent(segments[1]) : '';
    if (!/^UC[A-Za-z0-9_-]{18,30}$/.test(channelId)) {
      return {
        valid: false,
        error: 'Invalid YouTube Channel ID. Standard channel IDs start with "UC" (e.g., youtube.com/channel/UC...).',
        originalUrl: rawInput,
        normalizedUrl: '',
      };
    }
    const tab = normalizeTab(segments[2]?.toLowerCase());
    return {
      valid: true,
      originalUrl: rawInput,
      normalizedUrl: `https://www.youtube.com/channel/${channelId}`,
      identifierType: 'channel_id',
      identifier: channelId,
      tab,
    };
  }

  // Format 3: /c/channelname[/tab]
  if (firstLower === 'c') {
    const customName = segments[1] ? decodeURIComponent(segments[1]) : '';
    if (!customName || !/^[A-Za-z0-9._%-]{1,100}$/.test(customName)) {
      return {
        valid: false,
        error: 'Invalid custom channel URL. Example: youtube.com/c/channelname',
        originalUrl: rawInput,
        normalizedUrl: '',
      };
    }
    const tab = normalizeTab(segments[2]?.toLowerCase());
    return {
      valid: true,
      originalUrl: rawInput,
      normalizedUrl: `https://www.youtube.com/c/${customName}`,
      identifierType: 'custom',
      identifier: customName,
      tab,
    };
  }

  // Format 4: /user/username[/tab]
  if (firstLower === 'user') {
    const username = segments[1] ? decodeURIComponent(segments[1]) : '';
    if (!username || !/^[A-Za-z0-9._%-]{1,100}$/.test(username)) {
      return {
        valid: false,
        error: 'Invalid legacy user URL. Example: youtube.com/user/username',
        originalUrl: rawInput,
        normalizedUrl: '',
      };
    }
    const tab = normalizeTab(segments[2]?.toLowerCase());
    return {
      valid: true,
      originalUrl: rawInput,
      normalizedUrl: `https://www.youtube.com/user/${username}`,
      identifierType: 'user',
      identifier: username,
      tab,
    };
  }

  return {
    valid: false,
    error: 'Unrecognized YouTube channel format. Supported: /@handle, /channel/ID, /c/name, or /user/name.',
    originalUrl: rawInput,
    normalizedUrl: '',
  };
}

function normalizeTab(rawTab?: string): ParsedYouTubeChannelUrl['tab'] {
  if (!rawTab || !CHANNEL_TABS.has(rawTab)) return 'videos';
  if (rawTab === 'live') return 'streams';
  return rawTab as ParsedYouTubeChannelUrl['tab'];
}

/**
 * Validates that a video or avatar URL uses safe http/https protocols only.
 */
export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function extractYouTubeVideoId(urlOrId: string): string | null {
  const trimmed = (urlOrId || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (parsed.hostname.includes('youtu.be')) {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (parsed.hostname.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'embed') && parts[1]) {
        return /^[A-Za-z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}
