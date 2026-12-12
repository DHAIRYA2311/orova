import { useEffect } from 'react';
import { useRouterState } from '@tanstack/react-router';
import {
  isTrackedVisitorPath,
  sendTelemetryHeartbeat,
  trackPageView,
  trackTelemetryError,
} from '@/lib/telemetry';

export function VisitorTracker() {
  const routerState = useRouterState();
  const pathname = routerState.location.pathname;
  const searchStr =
    typeof routerState.location.searchStr === 'string'
      ? routerState.location.searchStr
      : '';
  const fullPath = `${pathname}${searchStr}`;

  // Track route changes automatically on storefront / public pages
  useEffect(() => {
    if (!isTrackedVisitorPath(pathname)) return;
    trackPageView(fullPath);
  }, [fullPath, pathname]);

  // Periodic duration heartbeat + tab exit beacon + global unhandled error listeners
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && isTrackedVisitorPath(window.location.pathname)) {
        sendTelemetryHeartbeat(false);
      }
    }, 15000);

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && isTrackedVisitorPath(window.location.pathname)) {
        sendTelemetryHeartbeat(true);
      }
    };

    const handlePageHide = () => {
      if (isTrackedVisitorPath(window.location.pathname)) {
        sendTelemetryHeartbeat(true);
      }
    };

    const handleWindowError = (event: ErrorEvent) => {
      if (!isTrackedVisitorPath(window.location.pathname)) return;
      if (!event?.message || event.message.includes('ResizeObserver loop')) return;
      trackTelemetryError('js_error', {
        path: window.location.pathname + window.location.search,
        statusCode: 500,
        message: event.message,
        stack: event.error?.stack || `${event.filename}:${event.lineno}:${event.colno}`,
      });
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      if (!isTrackedVisitorPath(window.location.pathname)) return;
      const reason = event?.reason;
      const msg =
        reason instanceof Error
          ? reason.message
          : typeof reason === 'string'
          ? reason
          : 'Unhandled promise rejection';
      if (!msg || msg.includes('telemetry')) return;
      trackTelemetryError('js_error', {
        path: window.location.pathname + window.location.search,
        statusCode: 500,
        message: msg,
        stack: reason instanceof Error ? reason.stack : undefined,
      });
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('error', handleWindowError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('error', handleWindowError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, []);

  return null;
}
