import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "@/lib/axios";
import {
  Activity,
  Users,
  Clock,
  AlertTriangle,
  Eye,
  RefreshCw,
  Monitor,
  Smartphone,
  Tablet,
  Globe,
  Search,
  X,
  ChevronRight,
  Trash2,
  ArrowRight,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { CustomSelect } from "@/components/CustomSelect";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/telemetry")({
  component: VisitorTelemetryPage,
});

function formatDuration(totalSeconds: number | undefined | null): string {
  const secs = Math.max(0, Math.round(Number(totalSeconds || 0)));
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  const remSecs = secs % 60;
  if (mins < 60) {
    return remSecs > 0 ? `${mins}m ${remSecs}s` : `${mins}m`;
  }
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs}h ${remMins}m`;
}

function formatMinutesLabel(totalSeconds: number | undefined | null): string {
  const secs = Math.max(0, Number(totalSeconds || 0));
  const mins = secs / 60;
  return `${mins.toFixed(1)} mins`;
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function getDeviceIcon(device?: string) {
  if (device === "mobile") return <Smartphone className="w-3.5 h-3.5 text-gray-500" />;
  if (device === "tablet") return <Tablet className="w-3.5 h-3.5 text-gray-500" />;
  return <Monitor className="w-3.5 h-3.5 text-gray-500" />;
}

function getEventBadge(eventType: string, statusCode?: number | null) {
  switch (eventType) {
    case "not_found":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
          404 Not Found
        </span>
      );
    case "boundary_error":
    case "js_error":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
          {eventType === "boundary_error" ? "Page Crash" : "JS Error"}
        </span>
      );
    case "api_error":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800 border border-red-200">
          API {statusCode || "Err"}
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          Page View
        </span>
      );
  }
}

function VisitorTelemetryPage() {
  const queryClient = useQueryClient();
  const [range, setRange] = useState("24h");
  const [filter, setFilter] = useState<"all" | "live" | "errors">("all");
  const [search, setSearch] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [selectedSession, setSelectedSession] = useState<any | null>(null);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["admin-telemetry", range, filter, search],
    queryFn: async () => {
      const res = await axios.get("/api/admin/telemetry", {
        params: { range, filter, search, per_page: 25 },
      });
      return res.data;
    },
    refetchInterval: autoRefresh ? 15000 : false,
  });

  const clearMutation = useMutation({
    mutationFn: async () => {
      const res = await axios.delete("/api/admin/telemetry/clear");
      return res.data;
    },
    onSuccess: (res: any) => {
      toast.success(res.message || "Telemetry history cleared.");
      setSelectedSession(null);
      queryClient.invalidateQueries({ queryKey: ["admin-telemetry"] });
    },
    onError: () => {
      toast.error("Failed to clear telemetry logs.");
    },
  });

  const summary = data?.summary || {};
  const topPages: any[] = data?.top_pages || [];
  const recentErrors: any[] = data?.recent_errors || [];
  const sessions: any[] = data?.sessions?.data || [];

  return (
    <div className="space-y-6 pb-14">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-bold text-gray-900">Visitor Telemetry</h2>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>{summary.live_now ?? 0} Live Now</span>
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Real-time storefront visitor tracking: entry timestamp, pages visited, minutes spent per session &amp; page, plus 404 and runtime error logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-40">
            <CustomSelect
              value={range}
              onChange={(e) => setRange(e.target.value)}
              className="w-full"
            >
              <option value="24h">Last 24 Hours</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="all">All History</option>
            </CustomSelect>
          </div>

          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              autoRefresh
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Auto-Sync: {autoRefresh ? "ON (15s)" : "OFF"}</span>
          </button>

          <button
            type="button"
            onClick={() => refetch()}
            className="px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin text-[#541B2B]" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            disabled={clearMutation.isPending}
            onClick={() => {
              if (window.confirm("Clear all recorded visitor telemetry sessions?")) {
                clearMutation.mutate();
              }
            }}
            className="px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Logs</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-gray-500 font-medium">
            <span>Total Visits / Visitors</span>
            <Users className="w-4 h-4 text-[#541B2B]" />
          </div>
          <div className="text-2xl font-bold text-gray-900 mt-2 font-mono">
            {summary.total_sessions ?? 0}
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            {summary.unique_visitors ?? 0} unique visitors • {summary.live_now ?? 0} active now
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-gray-500 font-medium">
            <span>Avg. Time on Store</span>
            <Clock className="w-4 h-4 text-[#EA580C]" />
          </div>
          <div className="text-2xl font-bold text-gray-900 mt-2 font-mono">
            {formatMinutesLabel(summary.avg_duration_seconds)}
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            Exact average: {formatDuration(summary.avg_duration_seconds)} per visit
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-gray-500 font-medium">
            <span>Pages Visited</span>
            <Eye className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-gray-900 mt-2 font-mono">
            {summary.total_page_views ?? 0}
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            Tracked across storefront &amp; checkout routes
          </p>
        </div>

        <div
          className={`rounded-2xl border p-5 shadow-2xs ${
            (summary.total_errors ?? 0) > 0
              ? "bg-rose-50/70 border-rose-200"
              : "bg-white border-gray-200/80"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-gray-600">
            <span>Error &amp; 404 Hits</span>
            <AlertTriangle
              className={`w-4 h-4 ${(summary.total_errors ?? 0) > 0 ? "text-rose-600" : "text-gray-400"}`}
            />
          </div>
          <div
            className={`text-2xl font-bold mt-2 font-mono ${
              (summary.total_errors ?? 0) > 0 ? "text-rose-700" : "text-gray-900"
            }`}
          >
            {summary.total_errors ?? 0}
          </div>
          <p className="text-[11px] text-gray-500 mt-1">
            {summary.not_found_count ?? 0} 404 pages • {summary.sessions_with_errors ?? 0} sessions affected
          </p>
        </div>
      </div>

      {/* Top Pages & Recent Errors Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Visited Pages */}
        <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#541B2B]" />
              <span>Most Visited Pages &amp; Avg. Time</span>
            </h3>
            <span className="text-[11px] text-gray-400">Views / Time</span>
          </div>

          {topPages.length === 0 ? (
            <p className="text-xs text-gray-400 py-8 text-center">No storefront page visits recorded yet.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {topPages.map((pg: any) => (
                <div key={pg.path} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <span className="font-mono font-semibold text-gray-800 truncate">{pg.path}</span>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 font-mono font-bold">
                      {pg.views} views
                    </span>
                    <span className="text-[11px] text-gray-500 font-mono w-16 text-right">
                      {formatDuration(pg.avg_duration_seconds)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Error & 404 Pages Feed */}
        <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <span>Error Pages &amp; Broken Routes Hit</span>
            </h3>
            <span className="text-[11px] text-gray-400">Latest 15</span>
          </div>

          {recentErrors.length === 0 ? (
            <div className="py-8 text-center text-xs text-emerald-700 flex flex-col items-center gap-1.5">
              <CheckCircle2 className="w-6 h-6 text-emerald-500" />
              <span className="font-semibold">Zero storefront errors or 404s in this window!</span>
            </div>
          ) : (
            <div className="divide-y divide-gray-100 max-h-64 overflow-y-auto pr-1">
              {recentErrors.map((err: any) => (
                <div key={err.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {getEventBadge(err.event_type, err.status_code)}
                      <span className="font-mono font-semibold text-gray-900 truncate">{err.path}</span>
                    </div>
                    {err.error_message && (
                      <p className="text-[11px] text-rose-700 truncate">{err.error_message}</p>
                    )}
                    <p className="text-[10px] text-gray-400">
                      {err.visitor_name} • {err.browser || "Browser"} • {formatDateTime(err.occurred_at)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const match = sessions.find((s) => s.id === err.visitor_session_id);
                      if (match) {
                        setSelectedSession(match);
                      } else {
                        axios.get(`/api/admin/telemetry/${err.visitor_session_id}`).then((res) => {
                          if (res.data?.session) setSelectedSession(res.data.session);
                        });
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg border border-gray-200 hover:bg-gray-50 text-[11px] font-semibold text-gray-700 shrink-0"
                  >
                    Session
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Visitor Sessions Table */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs">
            {[
              { id: "all", label: "All Sessions" },
              { id: "live", label: `Live Right Now (${summary.live_now ?? 0})` },
              { id: "errors", label: `With Errors (${summary.sessions_with_errors ?? 0})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id as any)}
                className={`px-3.5 py-2 rounded-xl font-semibold transition-colors ${
                  filter === t.id
                    ? "bg-[#541B2B] text-white"
                    : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search path, customer, IP, error..."
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-[#541B2B]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/70 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                <th className="py-3 px-4">Visitor / Device</th>
                <th className="py-3 px-4">Entered At</th>
                <th className="py-3 px-4">Page Journey</th>
                <th className="py-3 px-4">Pages</th>
                <th className="py-3 px-4">Errors</th>
                <th className="py-3 px-4">Time Spent</th>
                <th className="py-3 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-gray-300" />
                    Loading visitor telemetry...
                  </td>
                </tr>
              ) : sessions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-400">
                    <Activity className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                    <p className="font-semibold text-gray-700">No visitor sessions recorded yet</p>
                    <p className="text-[11px] mt-0.5">
                      Storefront visits (`/` through `/shop`, `/products`, `/review`, etc.) appear automatically here.
                    </p>
                  </td>
                </tr>
              ) : (
                sessions.map((s: any) => (
                  <tr
                    key={s.id}
                    onClick={() => setSelectedSession(s)}
                    className="hover:bg-gray-50/80 cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-stone-100 border border-stone-200 flex items-center justify-center shrink-0">
                          {getDeviceIcon(s.device_type)}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-gray-900">
                              {s.user?.name || "Guest Visitor"}
                            </span>
                            {s.is_live && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-800">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                LIVE
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-gray-400 font-mono">
                            {s.browser || "Browser"} / {s.os || "OS"} • {s.ip_address || "-"}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-gray-600">
                      <span className="font-medium block">{formatDateTime(s.started_at)}</span>
                      <span className="text-[10px] text-gray-400">
                        Last seen {formatDateTime(s.last_seen_at)}
                      </span>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5 font-mono text-[11px] text-gray-800 max-w-xs truncate">
                        <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 font-semibold">
                          {s.entry_path}
                        </span>
                        {s.current_path && s.current_path !== s.entry_path && (
                          <>
                            <ArrowRight className="w-3 h-3 text-gray-400 shrink-0" />
                            <span className="px-1.5 py-0.5 rounded bg-orange-50 text-[#EA580C] font-semibold truncate">
                              {s.current_path}
                            </span>
                          </>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-mono font-bold text-gray-800">
                      {s.page_views_count}
                    </td>

                    <td className="py-3.5 px-4">
                      {s.error_count > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[11px]">
                          <XCircle className="w-3 h-3" />
                          {s.error_count} error{s.error_count > 1 ? "s" : ""}
                        </span>
                      ) : (
                        <span className="text-[11px] text-emerald-700 font-medium">Clean</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="font-mono font-bold text-[#541B2B] block">
                        {formatMinutesLabel(s.duration_seconds)}
                      </span>
                      <span className="text-[10px] text-gray-400 font-mono">
                        ({formatDuration(s.duration_seconds)})
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedSession(s);
                        }}
                        className="px-3 py-1.5 rounded-xl border border-gray-200 hover:border-gray-300 text-xs font-semibold text-gray-700"
                      >
                        Timeline
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Session Journey Drawer */}
      {selectedSession && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            onClick={() => setSelectedSession(null)}
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
          />
          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-xl bg-white shadow-2xl border-l border-gray-200 flex flex-col">
              <div className="p-6 border-b border-gray-100 bg-[#541B2B] text-white flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold">
                      {selectedSession.user?.name || "Guest Visitor"}
                    </h3>
                    {selectedSession.is_live && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500 text-white">
                        LIVE NOW
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-white/80 mt-0.5 font-mono">
                    {selectedSession.browser} • {selectedSession.os} • {selectedSession.ip_address}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSession(null)}
                  className="p-2 rounded-lg text-white/80 hover:text-white flex items-center gap-1 text-xs font-semibold"
                >
                  <ChevronRight className="w-4 h-4" />
                  <span>Close</span>
                </button>
              </div>

              {/* Session Summary Strip */}
              <div className="grid grid-cols-3 gap-3 p-4 bg-[#F5EFE5] border-b border-[#e6dac8] text-center text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold text-[#541B2B]/70 block">Total Duration</span>
                  <span className="font-mono font-black text-sm text-[#541B2B]">
                    {formatMinutesLabel(selectedSession.duration_seconds)} ({formatDuration(selectedSession.duration_seconds)})
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-[#541B2B]/70 block">Pages Visited</span>
                  <span className="font-mono font-black text-sm text-[#541B2B]">
                    {selectedSession.page_views_count}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-[#541B2B]/70 block">Errors Hit</span>
                  <span
                    className={`font-mono font-black text-sm ${
                      selectedSession.error_count > 0 ? "text-rose-700" : "text-emerald-700"
                    }`}
                  >
                    {selectedSession.error_count}
                  </span>
                </div>
              </div>

              {/* Chronological Timeline */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400">
                  Chronological Visitor Trail
                </h4>

                {(selectedSession.events || []).length === 0 ? (
                  <p className="text-xs text-gray-400">No events logged in this session.</p>
                ) : (
                  <div className="space-y-3 border-l-2 border-gray-200 pl-4 ml-1.5">
                    {(selectedSession.events || []).map((ev: any) => {
                      const isErr = ev.event_type !== "page_view";
                      return (
                        <div
                          key={ev.id}
                          className={`relative p-3.5 rounded-2xl border text-xs space-y-1.5 ${
                            isErr
                              ? "bg-rose-50/70 border-rose-200"
                              : "bg-gray-50/70 border-gray-200/80"
                          }`}
                        >
                          <span
                            className={`w-2.5 h-2.5 rounded-full absolute -left-[22px] top-4 ring-4 ring-white ${
                              isErr ? "bg-rose-500" : "bg-[#541B2B]"
                            }`}
                          />
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2">
                              {getEventBadge(ev.event_type, ev.status_code)}
                              <span className="font-mono font-bold text-gray-900">{ev.path}</span>
                            </div>
                            <span className="text-[11px] font-mono text-gray-500">
                              {ev.duration_seconds > 0 ? `Spent ${formatDuration(ev.duration_seconds)}` : "Active / Instant"}
                            </span>
                          </div>

                          {ev.page_title && (
                            <p className="text-[11px] text-gray-500 truncate">{ev.page_title}</p>
                          )}

                          {ev.error_message && (
                            <div className="p-2 rounded-lg bg-white border border-rose-200 text-rose-700 font-mono text-[11px] break-words">
                              {ev.error_message}
                            </div>
                          )}

                          <p className="text-[10px] text-gray-400 font-mono">
                            {formatDateTime(ev.occurred_at)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
