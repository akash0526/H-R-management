export function getBrowserApiBase(): string {
  return (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/$/, '');
}

export function getServerApiBase(): string {
  return (
    process.env.BACKEND_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://127.0.0.1:4000'
  )
    .trim()
    .replace(/\/$/, '');
}

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = typeof window === 'undefined' ? getServerApiBase() : getBrowserApiBase();
  return `${base}${normalizedPath}`;
}
