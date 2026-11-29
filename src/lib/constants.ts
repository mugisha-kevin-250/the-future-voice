export const OFFICIAL_CHANNEL = {
  name: 'THE FUTURE VOICE ONLINE TV',
  handle: 'thefuturevoiceonlinetv',
  handleAt: '@thefuturevoiceonlinetv',
  url: 'https://www.youtube.com/@thefuturevoiceonlinetv',
  subscribeUrl: 'https://www.youtube.com/@thefuturevoiceonlinetv?sub_confirmation=1',
} as const;

export function youtubeVideoUrl(videoId: string) {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

export function youtubeEmbedUrl(videoId: string) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
    throw new Error('Invalid YouTube video ID.');
  }
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;
}

export function formatCompactNumber(value: number | null | undefined) {
  if (value === null || value === undefined) return null;
  return new Intl.NumberFormat('en', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatDate(value: string | null | undefined) {
  if (!value) return '';
  return new Intl.DateTimeFormat('en', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value));
}

export function formatDuration(seconds: number | null | undefined) {
  if (!seconds) return '';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remaining = Math.floor(seconds % 60);
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`
    : `${minutes}:${String(remaining).padStart(2, '0')}`;
}
