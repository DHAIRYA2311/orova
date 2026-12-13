const VISITOR_KEY = 'orova_telemetry_vid';
const SESSION_KEY = 'orova_telemetry_sid';
const SESSION_START_KEY = 'orova_telemetry_start';
const BACKEND_BASE = String(import.meta.env.VITE_BACKEND_URL || '').replace(/\/+$/, '');

function telemetryUrl(endpoint: string): string {
  return `${BACKEND_BASE}${endpoint}`;
}

let activeEventId: number | null = null;
let activeEventEnteredAt = 0;
let activePath = '/';
let lastTrackedPageSignature = '';
let lastTrackedPageAt = 0;

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function isTrackedVisitorPath(pathname: string): boolean {
  if (!pathname) return false;
  // Track storefront & public pages; exclude staff Admin Portal clicks
  return !pathname.startsWith('/admin');
}

function getIds(): { visitorId: string; sessionKey: string; sessionStartMs: number } {
  if (typeof window === 'undefined') {
    return { visitorId: '', sessionKey: '', sessionStartMs: 0 };
  }

  let visitorId = localStorage.getItem(VISITOR_KEY) || '';
  if (!visitorId) {
    visitorId = generateId('vis');
    localStorage.setItem(VISITOR_KEY, visitorId);
  }

  let sessionKey = sessionStorage.getItem(SESSION_KEY) || '';
  let startRaw = sessionStorage.getItem(SESSION_START_KEY) || '';

  if (!sessionKey) {
    sessionKey = generateId('ses');
    startRaw = String(Date.now());
    sessionStorage.setItem(SESSION_KEY, sessionKey);
    sessionStorage.setItem(SESSION_START_KEY, startRaw);
  }

  const sessionStartMs = Number(startRaw) || Date.now();
  return { visitorId, sessionKey, sessionStartMs };
}

function getSessionDurationSeconds(sessionStartMs: number): number {
  return Math.max(0, Math.floor((Date.now() - sessionStartMs) / 1000));
}

function getHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('auth_token');
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }
  return headers;
}

export async function trackPageView(fullPath: string): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!isTrackedVisitorPath(fullPath)) return;

  // Guard duplicate strict-mode mounts for the exact same URL within 1.5s
  const now = Date.now();
  if (lastTrackedPageSignature === fullPath && now - lastTrackedPageAt < 1500) {
    return;
  }
  lastTrackedPageSignature = fullPath;
  lastTrackedPageAt = now;

  const { visitorId, sessionKey, sessionStartMs } = getIds();
  const prevEventId = activeEventId;
  const prevDurationSeconds =
    prevEventId && activeEventEnteredAt > 0
      ? Math.max(0, Math.floor((now - activeEventEnteredAt) / 1000))
      : 0;

  activePath = fullPath;
  activeEventEnteredAt = now;

  try {
    const res = await fetch(telemetryUrl('/api/public/telemetry/track'), {
      method: 'POST',
      headers: getHeaders(),
      keepalive: true,
      body: JSON.stringify({
        session_key: sessionKey,
        visitor_id: visitorId,
        event_type: 'page_view',
        path: fullPath,
        page_title: document.title || '',
        referrer: document.referrer || '',
        prev_event_id: prevEventId,
        prev_duration_seconds: prevDurationSeconds,
        duration_seconds: getSessionDurationSeconds(sessionStartMs),
      }),
    });
    if (res.ok) {
      const json = await res.json();
      if (json?.event_id) {
        activeEventId = Number(json.event_id);
      }
    }
  } catch {
    // Telemetry must never interrupt storefront experience
  }
}

export async function trackTelemetryError(
  eventType: 'not_found' | 'boundary_error' | 'js_error' | 'api_error',
  details: {
    path?: string;
    statusCode?: number;
    message?: string;
    stack?: string;
    meta?: Record<string, any>;
  }
): Promise<void> {
  if (typeof window === 'undefined') return;
  const path = details.path || window.location.pathname + window.location.search;
  if (!isTrackedVisitorPath(path)) return;

  const { visitorId, sessionKey, sessionStartMs } = getIds();

  try {
    await fetch(telemetryUrl('/api/public/telemetry/track'), {
      method: 'POST',
      headers: getHeaders(),
      keepalive: true,
      body: JSON.stringify({
        session_key: sessionKey,
        visitor_id: visitorId,
        event_type: eventType,
        path,
        page_title: document.title || '',
        status_code: details.statusCode,
        error_message: details.message || 'Unknown error',
        error_stack: details.stack || '',
        meta: details.meta || {},
        duration_seconds: getSessionDurationSeconds(sessionStartMs),
      }),
    });
  } catch {
    // Silent fail
  }
}

export function sendTelemetryHeartbeat(isExit = false): void {
  if (typeof window === 'undefined') return;
  const currentFull = window.location.pathname + window.location.search;
  if (!isTrackedVisitorPath(currentFull)) return;

  const { sessionKey, sessionStartMs } = getIds();
  if (!sessionKey) return;

  const payload = JSON.stringify({
    session_key: sessionKey,
    event_id: activeEventId,
    duration_seconds: getSessionDurationSeconds(sessionStartMs),
    event_duration_seconds:
      activeEventId && activeEventEnteredAt > 0
        ? Math.max(0, Math.floor((Date.now() - activeEventEnteredAt) / 1000))
        : 0,
    path: activePath || currentFull,
    is_exit: isExit,
  });

  if (isExit && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    const blob = new Blob([payload], { type: 'text/plain;charset=UTF-8' });
    navigator.sendBeacon(telemetryUrl('/api/public/telemetry/heartbeat'), blob);
    return;
  }

  fetch(telemetryUrl('/api/public/telemetry/heartbeat'), {
    method: 'POST',
    headers: getHeaders(),
    keepalive: true,
    body: payload,
  }).catch(() => {});
}
