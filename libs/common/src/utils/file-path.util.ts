// Tiện ích chuẩn hóa và xử lý đường dẫn tệp tin tương đối cho toàn bộ hệ thống backend.

const EXTERNAL_TRUSTED_HOSTS = [
  'images.unsplash.com',
  'lh3.googleusercontent.com',
  'avatars.githubusercontent.com',
  'res.cloudinary.com',
];

export function isExternalStorageUrl(urlOrPath?: string | null): boolean {
  if (!urlOrPath || typeof urlOrPath !== 'string') return false;
  const trimmed = urlOrPath.trim();
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) return false;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0') {
      return false;
    }
    return EXTERNAL_TRUSTED_HOSTS.some((trusted) => host.includes(trusted));
  } catch {
    return false;
  }
}

export function normalizeToRelativePath(urlOrPath?: string | null): string {
  if (!urlOrPath || typeof urlOrPath !== 'string') return '';
  const trimmed = urlOrPath.trim();
  if (!trimmed) return '';

  if (isExternalStorageUrl(trimmed)) {
    return trimmed;
  }

  let raw = trimmed;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      raw = parsed.pathname;
    } catch {
      raw = trimmed;
    }
  }

  try {
    raw = decodeURIComponent(raw);
  } catch {
    raw = raw;
  }

  let cleaned = raw.replace(/^\/+/, '');
  cleaned = cleaned.replace(/^(api\/)?media\/stream\//i, '');
  cleaned = cleaned.replace(/^lingosphere-media\//i, '');
  cleaned = cleaned.replace(/^\/+/, '');

  return cleaned;
}

export function normalizeQuestionMedia<T extends Record<string, unknown>>(question: T): T {
  if (!question || typeof question !== 'object') return question;
  const clone = { ...question } as Record<string, unknown>;
  if (typeof clone.image_url === 'string') {
    clone.image_url = normalizeToRelativePath(clone.image_url) || undefined;
  }
  if (typeof clone.media_url === 'string') {
    clone.media_url = normalizeToRelativePath(clone.media_url) || undefined;
  }
  if (typeof clone.audio_url === 'string') {
    clone.audio_url = normalizeToRelativePath(clone.audio_url) || undefined;
  }
  return clone as T;
}

export function normalizeQuestionsArray<T extends Record<string, unknown>>(questions?: T[] | null): T[] {
  if (!Array.isArray(questions)) return [];
  return questions.map((q) => normalizeQuestionMedia(q));
}

export function buildRuntimeMediaUrl(relativePath?: string | null, gatewayBaseUrl?: string): string {
  if (!relativePath || typeof relativePath !== 'string') return '';
  const trimmed = relativePath.trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }

  const base = (gatewayBaseUrl || '').replace(/\/+$/, '');
  const cleanKey = normalizeToRelativePath(trimmed);
  if (!cleanKey) return '';

  return base ? `${base}/media/stream/${cleanKey}` : `/media/stream/${cleanKey}`;
}
