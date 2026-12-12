import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  Bell,
  Volume2,
  VolumeX,
  ShoppingCart,
  Users,
  CheckCheck,
  Trash2,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  bindAudioUnlockOnce,
  isPortalSoundEnabled,
  playOrderChime,
  playVisitorChime,
  setPortalSoundEnabled,
} from '@/lib/notificationSound';

interface PortalAlertItem {
  id: string;
  type: 'visitor' | 'order';
  title: string;
  detail: string;
  href: string;
  created_at: string;
  unread?: boolean;
}

const POLL_INTERVAL_MS = 4500;
const STALE_AWAY_GAP_MS = 25000;

function formatRelativeTime(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}

export function PortalNotificationBell() {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(() => isPortalSoundEnabled());
  const [alerts, setAlerts] = useState<PortalAlertItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const cursorRef = useRef<{ visitorId: number; orderId: number; initialized: boolean }>({
    visitorId: 0,
    orderId: 0,
    initialized: false,
  });
  const seenIdsRef = useRef<Set<string>>(new Set());
  const lastActivePollAtRef = useRef<number>(Date.now());
  const containerRef = useRef<HTMLDivElement>(null);

  // Close popover when clicking outside
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const pollFeed = useCallback(async (forceBootstrap = false) => {
    if (typeof window === 'undefined') return;
    if (document.visibilityState !== 'visible') return;
    if (!window.location.pathname.startsWith('/admin')) return;

    const token = localStorage.getItem('auth_token');
    if (!token) return;

    const now = Date.now();
    const wasAwayTooLong = now - lastActivePollAtRef.current > STALE_AWAY_GAP_MS;
    const isBootstrap = forceBootstrap || !cursorRef.current.initialized || wasAwayTooLong;
    lastActivePollAtRef.current = now;

    const params = new URLSearchParams();
    if (isBootstrap) {
      params.set('bootstrap', '1');
    } else {
      params.set('since_visitor_id', String(cursorRef.current.visitorId));
      params.set('since_order_id', String(cursorRef.current.orderId));
    }

    try {
      const res = await fetch(`/api/admin/notifications/feed?${params.toString()}`, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) return;

      const data = await res.json();
      cursorRef.current = {
        visitorId: Number(data.latest_visitor_id || 0),
        orderId: Number(data.latest_order_id || 0),
        initialized: true,
      };

      // On bootstrap or returning from away, silently populate tray without ringing sounds or toasts
      if (data.bootstrap) {
        const recentList: PortalAlertItem[] = (data.recent || []).map((item: any) => ({
          ...item,
          unread: false,
        }));
        recentList.forEach((item) => seenIdsRef.current.add(item.id));
        setAlerts((prev) => (prev.length === 0 ? recentList : prev));
        return;
      }

      const incoming: PortalAlertItem[] = (data.events || []).filter(
        (ev: PortalAlertItem) => !seenIdsRef.current.has(ev.id)
      );
      if (incoming.length === 0) return;

      incoming.forEach((ev) => seenIdsRef.current.add(ev.id));

      const orderEvents = incoming.filter((e) => e.type === 'order');
      const visitorEvents = incoming.filter((e) => e.type === 'visitor');

      // Play at most ONE crisp short chime per active tick (Order takes sound priority)
      if (orderEvents.length > 0) {
        playOrderChime(false);
      } else if (visitorEvents.length > 0) {
        playVisitorChime(false);
      }

      // Trigger concise interactive portal toasts
      if (orderEvents.length === 1) {
        const ord = orderEvents[0];
        toast.success(ord.title, {
          description: ord.detail,
          action: {
            label: 'View Order',
            onClick: () => navigate({ to: ord.href as any }),
          },
        });
      } else if (orderEvents.length > 1) {
        toast.success(`${orderEvents.length} Orders created`, {
          description: 'Multiple new orders arrived just now.',
          action: {
            label: 'View Orders',
            onClick: () => navigate({ to: '/admin/orders' }),
          },
        });
      }

      if (visitorEvents.length === 1) {
        const vis = visitorEvents[0];
        toast(vis.title, {
          description: vis.detail,
          action: {
            label: 'Live Map',
            onClick: () => navigate({ to: '/admin/telemetry' }),
          },
        });
      } else if (visitorEvents.length > 1) {
        toast(`${visitorEvents.length} Visitors entered`, {
          description: 'Active visitors browsing your storefront right now.',
          action: {
            label: 'Telemetry',
            onClick: () => navigate({ to: '/admin/telemetry' }),
          },
        });
      }

      setAlerts((prev) => {
        const stamped = incoming.map((e) => ({ ...e, unread: true })).reverse();
        return [...stamped, ...prev].slice(0, 30);
      });
      setUnreadCount((c) => c + incoming.length);
    } catch {
      // Ignore transient network hiccups during polling
    }
  }, [navigate]);

  useEffect(() => {
    bindAudioUnlockOnce();

    // Initial silent baseline (zero sound, zero old popups)
    pollFeed(true);

    const interval = window.setInterval(() => {
      pollFeed(false);
    }, POLL_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        // Check elapsed away time cleanly; resyncs silently if returning after >25s
        pollFeed(false);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [pollFeed]);

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setPortalSoundEnabled(next);
    if (next) {
      playVisitorChime(true);
      toast.success('Portal alert chimes enabled.');
    } else {
      toast('Portal alert chimes muted.');
    }
  };

  const handleOpenBell = () => {
    setIsOpen((prev) => !prev);
    if (!isOpen && unreadCount > 0) {
      setUnreadCount(0);
      setAlerts((prev) => prev.map((a) => ({ ...a, unread: false })));
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleOpenBell}
        className={`relative p-2 rounded-xl transition-colors ${
          isOpen
            ? 'bg-[#541B2B]/10 text-[#541B2B]'
            : 'text-gray-500 hover:text-gray-800 hover:bg-gray-100'
        }`}
        aria-label="Live Portal Notifications"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#EA580C] text-white text-[9px] font-bold flex items-center justify-center shadow-xs">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white border border-gray-200 shadow-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150">
          {/* Header */}
          <div className="px-4 py-3 border-b border-gray-100 bg-[#F5EFE5]/60 flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold text-[#541B2B]">Live Portal Alerts</h4>
              <p className="text-[10px] text-gray-500">Real-time visitors &amp; orders while active</p>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleToggleSound}
                title={soundEnabled ? 'Mute alert chime' : 'Enable alert chime'}
                className={`p-1.5 rounded-lg border text-xs transition-colors ${
                  soundEnabled
                    ? 'bg-white border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                    : 'bg-gray-100 border-gray-200 text-gray-400 hover:text-gray-600'
                }`}
              >
                {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => playOrderChime(true)}
                title="Test short chime"
                className="px-2 py-1 rounded-lg bg-white border border-gray-200 hover:bg-gray-50 text-[10px] font-semibold text-gray-700 flex items-center gap-1"
              >
                <Sparkles className="w-3 h-3 text-[#EA580C]" />
                <span>Test</span>
              </button>
            </div>
          </div>

          {/* Alerts List */}
          <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
            {alerts.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-gray-400">
                No recent visitor or order alerts yet.
              </div>
            ) : (
              alerts.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    navigate({ to: a.href as any });
                  }}
                  className={`w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors flex items-start gap-3 ${
                    a.unread ? 'bg-orange-50/40' : 'bg-white'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                      a.type === 'order'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-[#541B2B]/10 text-[#541B2B]'
                    }`}
                  >
                    {a.type === 'order' ? (
                      <ShoppingCart className="w-4 h-4" />
                    ) : (
                      <Users className="w-4 h-4" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-gray-900">{a.title}</span>
                      <span className="text-[10px] text-gray-400 shrink-0">
                        {formatRelativeTime(a.created_at)}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-0.5 line-clamp-2">{a.detail}</p>
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Footer Actions */}
          <div className="px-4 py-2.5 border-t border-gray-100 bg-gray-50/60 flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={() => {
                setUnreadCount(0);
                setAlerts((prev) => prev.map((a) => ({ ...a, unread: false })));
              }}
              className="text-gray-600 hover:text-gray-900 font-semibold inline-flex items-center gap-1"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark read</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAlerts([]);
                setUnreadCount(0);
              }}
              className="text-rose-600 hover:text-rose-800 font-semibold inline-flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear list</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
