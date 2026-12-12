import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "@/lib/axios";
import { CustomSelect } from "@/components/CustomSelect";
import { toast } from "sonner";
import {
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Lock,
  Unlock,
  FileSearch,
  Globe,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  RefreshCw,
  LogOut,
  Trash2,
  Ban,
  Plus,
  Search,
  UserX,
  Activity,
  Server,
  Eye,
  X,
} from "lucide-react";

export const Route = createFileRoute("/admin/security")({
  component: SecurityPanelPage,
});

type TabKey = "overview" | "audit" | "sessions" | "logins" | "firewall" | "policies";

function formatDateTime(iso?: string | null): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function getSeverityBadge(severity: string) {
  switch (severity) {
    case "critical":
      return "bg-rose-100 text-rose-800 border-rose-200";
    case "warning":
      return "bg-amber-100 text-amber-800 border-amber-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

function getRoleBadge(role?: string | null) {
  switch (role) {
    case "admin":
      return "bg-[#541B2B] text-white";
    case "manager":
      return "bg-amber-100 text-amber-800";
    case "staff":
      return "bg-blue-100 text-blue-800";
    default:
      return "bg-gray-100 text-gray-700";
  }
}

function getLoginStatusBadge(status: string) {
  switch (status) {
    case "success":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "locked":
      return "bg-amber-100 text-amber-800 border-amber-200";
    case "blocked_ip":
      return "bg-rose-100 text-rose-800 border-rose-200";
    default:
      return "bg-red-50 text-red-700 border-red-200";
  }
}

function SecurityPanelPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabKey>("overview");

  // Audit Log filters
  const [auditSearch, setAuditSearch] = useState("");
  const [auditModule, setAuditModule] = useState("all");
  const [auditSeverity, setAuditSeverity] = useState("all");
  const [auditPage, setAuditPage] = useState(1);
  const [selectedAuditItem, setSelectedAuditItem] = useState<any | null>(null);

  // Login Monitor filters
  const [loginStatus, setLoginStatus] = useState("all");
  const [loginSearch, setLoginSearch] = useState("");
  const [loginPage, setLoginPage] = useState(1);

  // Firewall Add IP Form
  const [newIp, setNewIp] = useState("");
  const [newIpType, setNewIpType] = useState<"block" | "allow">("block");
  const [newIpReason, setNewIpReason] = useState("");
  const [newIpDuration, setNewIpDuration] = useState("0");

  // Policies Form State
  const [policyForm, setPolicyForm] = useState({
    max_login_attempts: 5,
    lockout_minutes: 15,
    session_idle_minutes: 480,
    min_password_length: 8,
    require_uppercase_number: false,
    admin_ip_allowlist_enabled: false,
    alert_admin_new_ip: true,
  });

  // Queries
  const overviewQuery = useQuery({
    queryKey: ["admin-security-overview"],
    queryFn: async () => {
      const res = await axios.get("/api/admin/security/overview");
      return res.data;
    },
    refetchInterval: 30000,
  });

  useEffect(() => {
    if (overviewQuery.data?.policies) {
      setPolicyForm(overviewQuery.data.policies);
    }
  }, [overviewQuery.data?.policies]);

  const auditQuery = useQuery({
    queryKey: ["admin-security-audit", auditModule, auditSeverity, auditSearch, auditPage],
    queryFn: async () => {
      const res = await axios.get("/api/admin/security/audit-logs", {
        params: {
          module: auditModule,
          severity: auditSeverity,
          search: auditSearch,
          page: auditPage,
          per_page: 20,
        },
      });
      return res.data;
    },
    enabled: activeTab === "audit" || activeTab === "overview",
  });

  const sessionsQuery = useQuery({
    queryKey: ["admin-security-sessions"],
    queryFn: async () => {
      const res = await axios.get("/api/admin/security/sessions");
      return res.data;
    },
    enabled: activeTab === "sessions",
  });

  const loginsQuery = useQuery({
    queryKey: ["admin-security-logins", loginStatus, loginSearch, loginPage],
    queryFn: async () => {
      const res = await axios.get("/api/admin/security/login-attempts", {
        params: {
          status: loginStatus,
          search: loginSearch,
          page: loginPage,
          per_page: 20,
        },
      });
      return res.data;
    },
    enabled: activeTab === "logins",
  });

  const firewallQuery = useQuery({
    queryKey: ["admin-security-firewall"],
    queryFn: async () => {
      const res = await axios.get("/api/admin/security/blocked-ips");
      return res.data;
    },
    enabled: activeTab === "firewall",
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-security-overview"] });
    queryClient.invalidateQueries({ queryKey: ["admin-security-audit"] });
    queryClient.invalidateQueries({ queryKey: ["admin-security-sessions"] });
    queryClient.invalidateQueries({ queryKey: ["admin-security-logins"] });
    queryClient.invalidateQueries({ queryKey: ["admin-security-firewall"] });
  };

  // Mutations
  const revokeSessionMutation = useMutation({
    mutationFn: async (sessionId: number) => {
      const res = await axios.delete(`/api/admin/security/sessions/${sessionId}`);
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data.message || "Session terminated.");
      refreshAll();
    },
    onError: (err: any) => toast.error(err.response?.data?.message || "Failed to terminate session."),
  });

  const revokeAllOthersMutation = useMutation({
    mutationFn: async () => {
      const res = await axios.post("/api/admin/security/sessions/revoke-others");
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data.message || "All other sessions terminated.");
      refreshAll();
    },
    onError: (err: any) => toast.error(err.response?.data?.message || "Lockdown action failed."),
  });

  const addIpRuleMutation = useMutation({
    mutationFn: async (payload: { ip_address: string; type: "block" | "allow"; reason?: string; duration_hours?: number }) => {
      const res = await axios.post("/api/admin/security/blocked-ips", payload);
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data.message || "IP rule saved.");
      setNewIp("");
      setNewIpReason("");
      refreshAll();
    },
    onError: (err: any) => toast.error(err.response?.data?.message || "Invalid IP or rule error."),
  });

  const toggleIpRuleMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.patch(`/api/admin/security/blocked-ips/${id}/toggle`);
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data.message || "Rule toggled.");
      refreshAll();
    },
    onError: (err: any) => toast.error(err.response?.data?.message || "Failed to toggle rule."),
  });

  const deleteIpRuleMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.delete(`/api/admin/security/blocked-ips/${id}`);
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data.message || "Rule deleted.");
      refreshAll();
    },
    onError: (err: any) => toast.error(err.response?.data?.message || "Failed to delete rule."),
  });

  const purgeAuditMutation = useMutation({
    mutationFn: async (olderThanDays: number) => {
      const res = await axios.delete("/api/admin/security/audit-logs/purge", {
        data: { older_than_days: olderThanDays },
      });
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data.message || "Audit logs purged.");
      refreshAll();
    },
    onError: (err: any) => toast.error(err.response?.data?.message || "Purge failed."),
  });

  const savePoliciesMutation = useMutation({
    mutationFn: async (payload: typeof policyForm) => {
      const res = await axios.put("/api/admin/security/policies", payload);
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data.message || "Security policies updated.");
      refreshAll();
    },
    onError: (err: any) => toast.error(err.response?.data?.message || "Failed to update policies."),
  });

  const summary = overviewQuery.data?.summary || {};
  const checks = overviewQuery.data?.environment_checks || [];
  const roleMatrix = overviewQuery.data?.role_matrix || [];
  const yourIp = overviewQuery.data?.your_ip || "";

  const tabs: { key: TabKey; label: string; icon: any; badge?: string | number }[] = [
    { key: "overview", label: "Overview & Checks", icon: ShieldCheck },
    { key: "audit", label: "Audit Log", icon: FileSearch, badge: summary.audit_events_24h ?? 0 },
    { key: "sessions", label: "Active Sessions", icon: KeyRound, badge: summary.active_sessions ?? 0 },
    { key: "logins", label: "Login Monitor", icon: Lock, badge: summary.failed_logins_24h || undefined },
    { key: "firewall", label: "IP Firewall", icon: Globe, badge: summary.blocked_ips || undefined },
    { key: "policies", label: "Security Policies", icon: ShieldAlert },
  ];

  return (
    <div className="space-y-6 pb-10">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-linear-to-r from-[#541B2B] to-[#3B101D] text-white p-6 rounded-2xl shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#F5EFE5]/80 mb-1">
            <ShieldCheck className="w-4 h-4 text-amber-300" />
            OROVA Defense & Compliance Center
          </div>
          <h2 className="text-xl md:text-2xl font-bold tracking-tight">Security Panel</h2>
          <p className="text-xs text-[#F5EFE5]/80 mt-1">
            Monitor admin actions, terminate live Sanctum sessions, stop brute-force logins, block abusive IPs, and enforce portal security policies.
            {yourIp && <span className="ml-2 font-mono bg-white/10 px-2 py-0.5 rounded-md">Your IP: {yourIp}</span>}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={refreshAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold border border-white/15 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${overviewQuery.isFetching ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            disabled={revokeAllOthersMutation.isPending}
            onClick={() => {
              if (window.confirm("Force logout ALL other active users & devices across the portal? Only your current session will remain active.")) {
                revokeAllOthersMutation.mutate();
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
          >
            <LogOut className="w-3.5 h-3.5" />
            Revoke Other Sessions
          </button>
        </div>
      </div>

      {/* 6 KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-gray-400 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Safety Score</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-gray-900">{summary.security_score ?? 100}%</div>
          <div className="text-[11px] text-emerald-600 font-medium mt-0.5">System posture</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-gray-400 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Active Sessions</span>
            <KeyRound className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-gray-900">{summary.active_sessions ?? 0}</div>
          <div className="text-[11px] text-gray-500 mt-0.5">Live Sanctum tokens</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-gray-400 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Failed Logins</span>
            <AlertTriangle className={`w-4 h-4 ${(summary.failed_logins_24h || 0) > 0 ? "text-amber-600" : "text-gray-400"}`} />
          </div>
          <div className="text-2xl font-bold text-gray-900">{summary.failed_logins_24h ?? 0}</div>
          <div className="text-[11px] text-gray-500 mt-0.5">Last 24 hours ({summary.success_logins_24h ?? 0} ok)</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-gray-400 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Blocked IPs</span>
            <Ban className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-gray-900">{summary.blocked_ips ?? 0}</div>
          <div className="text-[11px] text-gray-500 mt-0.5">{summary.allowlisted_ips ?? 0} allowlisted</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-gray-400 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Audit Events</span>
            <Activity className="w-4 h-4 text-[#541B2B]" />
          </div>
          <div className="text-2xl font-bold text-gray-900">{summary.audit_events_24h ?? 0}</div>
          <div className="text-[11px] text-gray-500 mt-0.5">{summary.critical_events_24h ?? 0} alerts in 24h</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-gray-400 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Suspended</span>
            <UserX className="w-4 h-4 text-gray-500" />
          </div>
          <div className="text-2xl font-bold text-gray-900">{summary.inactive_users ?? 0}</div>
          <div className="text-[11px] text-gray-500 mt-0.5">{summary.pending_invites ?? 0} pending setup</div>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex flex-wrap gap-2 bg-gray-50 p-1.5 rounded-2xl border border-gray-200/70">
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? "bg-white text-[#541B2B] shadow-xs border border-[#541B2B]/20"
                  : "text-gray-500 hover:text-gray-900 hover:bg-white/60"
              }`}
            >
              <tab.icon className={`w-3.5 h-3.5 ${active ? "text-[#541B2B]" : "text-gray-400"}`} />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${active ? "bg-[#541B2B] text-white" : "bg-gray-200/80 text-gray-700"}`}>
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & HEALTH */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Environment Health Checklist */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-gray-200/80 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
                  <Server className="w-4 h-4 text-[#541B2B]" />
                  System Environment & Guard Checks
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">Real-time posture diagnostics for API, auth, mailer, and firewall.</p>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                {summary.security_score ?? 100}% Verified
              </span>
            </div>

            <div className="space-y-2.5">
              {checks.map((chk: any) => (
                <div key={chk.key} className="flex items-start justify-between gap-3 p-3 rounded-xl border border-gray-100 bg-gray-50/50">
                  <div className="flex items-start gap-2.5">
                    {chk.status === "pass" && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />}
                    {chk.status === "warn" && <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />}
                    {chk.status === "fail" && <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />}
                    {chk.status === "info" && <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />}
                    <div>
                      <div className="text-xs font-semibold text-gray-900">{chk.label}</div>
                      <div className="text-[11px] text-gray-500 mt-0.5">{chk.detail}</div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                      chk.status === "pass"
                        ? "bg-emerald-100 text-emerald-800"
                        : chk.status === "warn"
                        ? "bg-amber-100 text-amber-800"
                        : chk.status === "fail"
                        ? "bg-rose-100 text-rose-800"
                        : "bg-blue-100 text-blue-800"
                    }`}
                  >
                    {chk.status}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Role Permission Matrix & Recent Critical Alerts */}
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-white rounded-2xl border border-gray-200/80 p-5 space-y-4">
              <div>
                <h3 className="font-bold text-sm text-gray-900">Role-Based Access Matrix</h3>
                <p className="text-xs text-gray-500 mt-0.5">Enforced on every backend route via Sanctum + CheckRole middleware.</p>
              </div>
              <div className="space-y-3">
                {roleMatrix.map((item: any) => (
                  <div key={item.role} className="p-3 rounded-xl border border-gray-100 bg-gray-50/40">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${getRoleBadge(item.role)}`}>
                        {item.label}
                      </span>
                      <span className="text-[11px] font-mono text-gray-400">role:{item.role}</span>
                    </div>
                    <p className="text-[11px] text-gray-600 mb-2">{item.description}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(item.permissions || []).map((perm: string) => (
                        <span key={perm} className="px-2 py-0.5 rounded-md bg-white border border-gray-200 text-[10px] font-medium text-gray-700">
                          {perm}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200/80 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-gray-900">Recent Audit Highlights</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab("audit")}
                  className="text-xs font-semibold text-[#541B2B] hover:underline cursor-pointer"
                >
                  View Full Audit Log →
                </button>
              </div>
              <div className="space-y-2">
                {(auditQuery.data?.logs?.data || []).slice(0, 5).map((log: any) => (
                  <div key={log.id} className="flex items-center justify-between gap-3 text-xs p-2.5 rounded-xl border border-gray-100">
                    <div className="min-w-0">
                      <div className="font-medium text-gray-900 truncate">{log.summary}</div>
                      <div className="text-[11px] text-gray-400 mt-0.5">
                        {log.actor_name || "System"} • {log.ip_address || "-"} • {formatDateTime(log.created_at)}
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${getSeverityBadge(log.severity)}`}>
                      {log.severity}
                    </span>
                  </div>
                ))}
                {(auditQuery.data?.logs?.data || []).length === 0 && (
                  <p className="text-xs text-gray-400 py-4 text-center">No audit events recorded yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: AUDIT LOG */}
      {activeTab === "audit" && (
        <div className="bg-white rounded-2xl border border-gray-200/80 overflow-hidden">
          <div className="p-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={auditSearch}
                  onChange={(e) => {
                    setAuditSearch(e.target.value);
                    setAuditPage(1);
                  }}
                  placeholder="Search user, action, target, IP..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-[#541B2B]"
                />
              </div>

              <div className="w-40">
                <CustomSelect
                  value={auditModule}
                  onValueChange={(v) => {
                    setAuditModule(v);
                    setAuditPage(1);
                  }}
                  items={[
                    { value: "all", label: "All Modules" },
                    { value: "auth", label: "Auth & Logins" },
                    { value: "security", label: "Security & Firewall" },
                    { value: "users", label: "Users & Roles" },
                    { value: "settings", label: "System Settings" },
                    { value: "orders", label: "Orders" },
                  ]}
                />
              </div>

              <div className="w-36">
                <CustomSelect
                  value={auditSeverity}
                  onValueChange={(v) => {
                    setAuditSeverity(v);
                    setAuditPage(1);
                  }}
                  items={[
                    { value: "all", label: "All Severity" },
                    { value: "info", label: "Info" },
                    { value: "warning", label: "Warning" },
                    { value: "critical", label: "Critical" },
                  ]}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (window.confirm("Purge audit logs older than 30 days? Newer entries and a purge record will remain.")) {
                  purgeAuditMutation.mutate(30);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Purge &gt;30d
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/70 text-[11px] font-bold uppercase tracking-wider text-gray-500 border-b border-gray-100">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Module & Action</th>
                  <th className="py-3 px-4">Summary</th>
                  <th className="py-3 px-4">IP Address</th>
                  <th className="py-3 px-4">Severity</th>
                  <th className="py-3 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs">
                {(auditQuery.data?.logs?.data || []).map((log: any) => (
                  <tr key={log.id} className="hover:bg-gray-50/60">
                    <td className="py-3 px-4 whitespace-nowrap text-gray-500 font-mono text-[11px]">
                      {formatDateTime(log.created_at)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-gray-900">{log.actor_name || "System"}</div>
                      <div className="text-[11px] text-gray-400 flex items-center gap-1.5 mt-0.5">
                        <span>{log.actor_email || "-"}</span>
                        {log.actor_role && (
                          <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${getRoleBadge(log.actor_role)}`}>
                            {log.actor_role}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 text-[10px] font-bold uppercase">
                        {log.module}
                      </span>
                      <div className="text-[11px] font-mono text-gray-500 mt-1">{log.action}</div>
                    </td>
                    <td className="py-3 px-4 max-w-md text-gray-800">{log.summary}</td>
                    <td className="py-3 px-4 font-mono text-[11px] text-gray-600">{log.ip_address || "-"}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getSeverityBadge(log.severity)}`}>
                        {log.severity}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedAuditItem(log)}
                        className="p-1.5 rounded-lg text-gray-500 hover:text-[#541B2B] hover:bg-gray-100 cursor-pointer"
                        title="Inspect event"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
                {(auditQuery.data?.logs?.data || []).length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-gray-400 text-xs">
                      No audit events match your filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {auditQuery.data?.logs?.last_page > 1 && (
            <div className="p-3.5 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
              <span>
                Page {auditQuery.data.logs.current_page} of {auditQuery.data.logs.last_page} ({auditQuery.data.logs.total} events)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={auditPage <= 1}
                  onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-gray-200 disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={auditPage >= auditQuery.data.logs.last_page}
                  onClick={() => setAuditPage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-lg border border-gray-200 disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ACTIVE SESSIONS */}
      {activeTab === "sessions" && (
        <div className="bg-white rounded-2xl border border-gray-200/80 overflow-hidden">
          <div className="p-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-sm text-gray-900">Active Sanctum API Sessions</h3>
              <p className="text-xs text-gray-500">Force-logout individual sessions immediately or lock down all other sessions.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Terminate ALL other active user sessions immediately?")) {
                  revokeAllOthersMutation.mutate();
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Revoke All Other Sessions
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/70 text-[11px] font-bold uppercase tracking-wider text-gray-500 border-b border-gray-100">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Device / Token Name</th>
                  <th className="py-3 px-4">Last Login IP</th>
                  <th className="py-3 px-4">Last Used</th>
                  <th className="py-3 px-4">Issued At</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs">
                {(sessionsQuery.data?.sessions || []).map((sess: any) => (
                  <tr key={sess.id} className="hover:bg-gray-50/60">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-gray-900 flex items-center gap-2">
                        {sess.user_name}
                        {sess.is_current && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            Current Session
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-gray-400">{sess.user_email}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${getRoleBadge(sess.user_role)}`}>
                        {sess.user_role}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-medium text-gray-800">{sess.name}</td>
                    <td className="py-3 px-4 font-mono text-[11px] text-gray-600">{sess.ip_address || "-"}</td>
                    <td className="py-3 px-4 text-gray-500 font-mono text-[11px]">{formatDateTime(sess.last_used_at)}</td>
                    <td className="py-3 px-4 text-gray-500 font-mono text-[11px]">{formatDateTime(sess.created_at)}</td>
                    <td className="py-3 px-4 text-right">
                      {sess.is_current ? (
                        <span className="text-[11px] text-gray-400 font-medium">Protected</span>
                      ) : (
                        <button
                          type="button"
                          disabled={revokeSessionMutation.isPending}
                          onClick={() => revokeSessionMutation.mutate(sess.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 text-[11px] font-semibold cursor-pointer"
                        >
                          <LogOut className="w-3 h-3" />
                          Force Logout
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {(sessionsQuery.data?.sessions || []).length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-gray-400 text-xs">
                      No active Sanctum sessions found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: LOGIN MONITOR */}
      {activeTab === "logins" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white rounded-2xl border border-gray-200/80 overflow-hidden">
            <div className="p-4 border-b border-gray-100 flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={loginSearch}
                  onChange={(e) => {
                    setLoginSearch(e.target.value);
                    setLoginPage(1);
                  }}
                  placeholder="Search email, IP, failure reason..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-[#541B2B]"
                />
              </div>
              <div className="w-40">
                <CustomSelect
                  value={loginStatus}
                  onValueChange={(v) => {
                    setLoginStatus(v);
                    setLoginPage(1);
                  }}
                  items={[
                    { value: "all", label: "All Attempts" },
                    { value: "success", label: "Success" },
                    { value: "failed", label: "Failed" },
                    { value: "locked", label: "Locked Out" },
                    { value: "blocked_ip", label: "Blocked IP" },
                  ]}
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50/70 text-[11px] font-bold uppercase tracking-wider text-gray-500 border-b border-gray-100">
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">IP Address</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Note / Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-xs">
                  {(loginsQuery.data?.attempts?.data || []).map((att: any) => (
                    <tr key={att.id} className="hover:bg-gray-50/60">
                      <td className="py-3 px-4 font-mono text-[11px] text-gray-500 whitespace-nowrap">
                        {formatDateTime(att.created_at)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-gray-900">{att.email || "-"}</div>
                        {att.user?.role && (
                          <span className="text-[10px] text-gray-400 uppercase">{att.user.role}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-gray-700">{att.ip_address || "-"}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase ${getLoginStatusBadge(att.status)}`}>
                          {att.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-gray-600">{att.failure_reason || "Authenticated cleanly"}</td>
                    </tr>
                  ))}
                  {(loginsQuery.data?.attempts?.data || []).length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-gray-400 text-xs">
                        No login attempts logged yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Suspicious Offending IPs */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-gray-200/80 p-5 space-y-4 h-fit">
            <div>
              <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-600" />
                Top Failed Login IPs (24h)
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">Block repeated password-guessing sources immediately.</p>
            </div>
            <div className="space-y-2.5">
              {(loginsQuery.data?.suspicious_ips || []).map((item: any) => (
                <div key={item.ip_address} className="flex items-center justify-between gap-2 p-3 rounded-xl border border-gray-100 bg-gray-50/50">
                  <div>
                    <div className="font-mono text-xs font-bold text-gray-900">{item.ip_address}</div>
                    <div className="text-[11px] text-rose-600 font-semibold">{item.fail_count} failed attempts</div>
                  </div>
                  {item.is_blocked ? (
                    <span className="px-2 py-1 rounded-lg bg-rose-100 text-rose-800 text-[10px] font-bold">Blocked</span>
                  ) : (
                    <button
                      type="button"
                      disabled={item.ip_address === yourIp}
                      onClick={() =>
                        addIpRuleMutation.mutate({
                          ip_address: item.ip_address,
                          type: "block",
                          reason: `Repeated failed logins (${item.fail_count} in 24h)`,
                          duration_hours: 24,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      <Ban className="w-3 h-3" />
                      Block 24h
                    </button>
                  )}
                </div>
              ))}
              {(loginsQuery.data?.suspicious_ips || []).length === 0 && (
                <p className="text-xs text-gray-400 py-6 text-center">No repeated failed-login IPs in the past 24 hours.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: IP FIREWALL */}
      {activeTab === "firewall" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Add Rule Form */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-white rounded-2xl border border-gray-200/80 p-5 space-y-4">
              <div>
                <h3 className="font-bold text-sm text-gray-900">Add Firewall Rule</h3>
                <p className="text-xs text-gray-500 mt-0.5">Block abusive IPs or allowlist trusted office/admin IPs.</p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">IP Address (IPv4 or IPv6)</label>
                  <div className="flex gap-2">
                    <input
                      value={newIp}
                      onChange={(e) => setNewIp(e.target.value)}
                      placeholder="e.g. 203.0.113.45"
                      className="flex-1 px-3 py-2 text-xs font-mono border border-gray-200 rounded-xl focus:outline-none focus:border-[#541B2B]"
                    />
                    {yourIp && (
                      <button
                        type="button"
                        onClick={() => {
                          setNewIp(yourIp);
                          setNewIpType("allow");
                        }}
                        className="px-2.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-[11px] font-semibold text-gray-700 cursor-pointer"
                      >
                        Use Mine
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">Rule Type</label>
                  <CustomSelect
                    value={newIpType}
                    onValueChange={(v) => setNewIpType(v as "block" | "allow")}
                    items={[
                      { value: "block", label: "Block IP (Deny All Access)" },
                      { value: "allow", label: "Allowlist IP (Admin Trusted)" },
                    ]}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">Duration</label>
                  <CustomSelect
                    value={newIpDuration}
                    onValueChange={(v) => setNewIpDuration(v)}
                    items={[
                      { value: "0", label: "Permanent (Until Removed)" },
                      { value: "24", label: "24 Hours" },
                      { value: "168", label: "7 Days" },
                      { value: "720", label: "30 Days" },
                    ]}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">Reason / Note</label>
                  <input
                    value={newIpReason}
                    onChange={(e) => setNewIpReason(e.target.value)}
                    placeholder="e.g. Scraper / Spam orders / Mumbai Office"
                    className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-[#541B2B]"
                  />
                </div>

                <button
                  type="button"
                  disabled={!newIp.trim() || addIpRuleMutation.isPending}
                  onClick={() =>
                    addIpRuleMutation.mutate({
                      ip_address: newIp.trim(),
                      type: newIpType,
                      reason: newIpReason.trim() || undefined,
                      duration_hours: Number(newIpDuration) || 0,
                    })
                  }
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#541B2B] hover:bg-[#3F131F] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Save Firewall Rule
                </button>
              </div>
            </div>

            {/* Flagged Telemetry Visitor IPs */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-5 space-y-3">
              <div>
                <h3 className="font-bold text-sm text-gray-900">Flagged Telemetry Visitor IPs</h3>
                <p className="text-xs text-gray-500 mt-0.5">Visitors hitting repeated 404/error routes in the last 7 days.</p>
              </div>
              <div className="space-y-2">
                {(firewallQuery.data?.flagged_visitor_ips || []).map((v: any) => (
                  <div key={v.ip_address} className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-gray-100 bg-gray-50/50">
                    <div>
                      <div className="font-mono text-xs font-bold text-gray-900">{v.ip_address}</div>
                      <div className="text-[11px] text-amber-700">
                        {v.total_errors} errors • {v.sessions_count} sessions
                      </div>
                    </div>
                    {v.has_rule ? (
                      <span className="text-[10px] font-bold text-gray-500">Rule Set</span>
                    ) : (
                      <button
                        type="button"
                        disabled={v.ip_address === yourIp}
                        onClick={() =>
                          addIpRuleMutation.mutate({
                            ip_address: v.ip_address,
                            type: "block",
                            reason: `High error rate in Visitor Telemetry (${v.total_errors} errors)`,
                            duration_hours: 168,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Block IP
                      </button>
                    )}
                  </div>
                ))}
                {(firewallQuery.data?.flagged_visitor_ips || []).length === 0 && (
                  <p className="text-xs text-gray-400 py-4 text-center">No high-error visitor IPs flagged.</p>
                )}
              </div>
            </div>
          </div>

          {/* Active Firewall Rules Table */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-gray-200/80 overflow-hidden h-fit">
            <div className="p-4 border-b border-gray-100">
              <h3 className="font-bold text-sm text-gray-900">Configured IP Firewall Rules</h3>
              <p className="text-xs text-gray-500">Active rules apply in real time to every API & portal request.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50/70 text-[11px] font-bold uppercase tracking-wider text-gray-500 border-b border-gray-100">
                    <th className="py-3 px-4">IP Address</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Reason</th>
                    <th className="py-3 px-4">Blocked Hits</th>
                    <th className="py-3 px-4">Expires</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-xs">
                  {(firewallQuery.data?.rules || []).map((rule: any) => (
                    <tr key={rule.id} className="hover:bg-gray-50/60">
                      <td className="py-3 px-4 font-mono font-bold text-gray-900">{rule.ip_address}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                            rule.type === "block"
                              ? "bg-rose-50 text-rose-700 border-rose-200"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200"
                          }`}
                        >
                          {rule.type === "block" ? "Blocked" : "Allowlisted"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-gray-600">{rule.reason || "-"}</td>
                      <td className="py-3 px-4 font-mono text-gray-700">{rule.hit_count || 0}</td>
                      <td className="py-3 px-4 text-gray-500 text-[11px]">
                        {rule.expires_at ? formatDateTime(rule.expires_at) : "Permanent"}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => toggleIpRuleMutation.mutate(rule.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                            rule.is_active
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200"
                          }`}
                        >
                          {rule.is_active ? "Pause" : "Resume"}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteIpRuleMutation.mutate(rule.id)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Delete rule"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {(firewallQuery.data?.rules || []).length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-gray-400 text-xs">
                        No blocked or allowlisted IP rules configured yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: SECURITY POLICIES */}
      {activeTab === "policies" && (
        <div className="bg-white rounded-2xl border border-gray-200/80 p-6 max-w-3xl space-y-6">
          <div>
            <h3 className="font-bold text-base text-gray-900">Authentication & Firewall Policies</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Changes take effect immediately across API login, password changes, token idle timeout checks, and admin firewall rules.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Max Failed Login Attempts</label>
              <input
                type="number"
                min={2}
                max={20}
                value={policyForm.max_login_attempts}
                onChange={(e) => setPolicyForm((s) => ({ ...s, max_login_attempts: Number(e.target.value) || 5 }))}
                className="w-full px-3.5 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-[#541B2B]"
              />
              <p className="text-[11px] text-gray-400 mt-1">Temporary lockout triggers after this many failures.</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Lockout Duration (Minutes)</label>
              <input
                type="number"
                min={1}
                max={1440}
                value={policyForm.lockout_minutes}
                onChange={(e) => setPolicyForm((s) => ({ ...s, lockout_minutes: Number(e.target.value) || 15 }))}
                className="w-full px-3.5 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-[#541B2B]"
              />
              <p className="text-[11px] text-gray-400 mt-1">Cooldown window before retrying login.</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Session Idle Timeout (Minutes)</label>
              <input
                type="number"
                min={15}
                max={10080}
                value={policyForm.session_idle_minutes}
                onChange={(e) => setPolicyForm((s) => ({ ...s, session_idle_minutes: Number(e.target.value) || 480 }))}
                className="w-full px-3.5 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-[#541B2B]"
              />
              <p className="text-[11px] text-gray-400 mt-1">Default 480 mins (8 hours). Inactive tokens auto-expire.</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Minimum Password Length</label>
              <input
                type="number"
                min={6}
                max={32}
                value={policyForm.min_password_length}
                onChange={(e) => setPolicyForm((s) => ({ ...s, min_password_length: Number(e.target.value) || 8 }))}
                className="w-full px-3.5 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-[#541B2B]"
              />
              <p className="text-[11px] text-gray-400 mt-1">Enforced on sign-ups, invited password setups, and updates.</p>
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-gray-100">
            <label className="flex items-start justify-between gap-4 p-3.5 rounded-xl border border-gray-200/80 cursor-pointer hover:bg-gray-50/50">
              <div>
                <div className="text-xs font-bold text-gray-900">Require Mixed Case & Numbers in Passwords</div>
                <div className="text-[11px] text-gray-500 mt-0.5">Forces at least one uppercase letter, lowercase letter, and number on new passwords.</div>
              </div>
              <input
                type="checkbox"
                checked={policyForm.require_uppercase_number}
                onChange={(e) => setPolicyForm((s) => ({ ...s, require_uppercase_number: e.target.checked }))}
                className="mt-1 h-4 w-4 accent-[#541B2B]"
              />
            </label>

            <label className="flex items-start justify-between gap-4 p-3.5 rounded-xl border border-gray-200/80 cursor-pointer hover:bg-gray-50/50">
              <div>
                <div className="text-xs font-bold text-gray-900">Email Alert on New Admin IP Sign-In</div>
                <div className="text-[11px] text-gray-500 mt-0.5">Automatically sends a security alert email when an Administrator signs in from a previously unseen IP.</div>
              </div>
              <input
                type="checkbox"
                checked={policyForm.alert_admin_new_ip}
                onChange={(e) => setPolicyForm((s) => ({ ...s, alert_admin_new_ip: e.target.checked }))}
                className="mt-1 h-4 w-4 accent-[#541B2B]"
              />
            </label>

            <label className="flex items-start justify-between gap-4 p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 cursor-pointer">
              <div>
                <div className="text-xs font-bold text-gray-900">Enforce Admin IP Allowlist Firewall</div>
                <div className="text-[11px] text-gray-600 mt-0.5">
                  Restricts `/api/admin/*` strictly to Allowlisted IPs in the IP Firewall tab. Enabling this automatically adds your current IP ({yourIp || "detected session IP"}) to prevent lockout.
                </div>
              </div>
              <input
                type="checkbox"
                checked={policyForm.admin_ip_allowlist_enabled}
                onChange={(e) => setPolicyForm((s) => ({ ...s, admin_ip_allowlist_enabled: e.target.checked }))}
                className="mt-1 h-4 w-4 accent-[#541B2B]"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={savePoliciesMutation.isPending}
              onClick={() => savePoliciesMutation.mutate(policyForm)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#541B2B] hover:bg-[#3F131F] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {policyForm.admin_ip_allowlist_enabled ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              Save Security Policies
            </button>
          </div>
        </div>
      )}

      {/* Audit Detail Modal */}
      {selectedAuditItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-xl border border-gray-200">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm text-gray-900">Audit Event #{selectedAuditItem.id}</h4>
              <button
                type="button"
                onClick={() => setSelectedAuditItem(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div><span className="font-semibold text-gray-500">Action:</span> <span className="font-mono">{selectedAuditItem.action}</span></div>
              <div><span className="font-semibold text-gray-500">Summary:</span> {selectedAuditItem.summary}</div>
              <div><span className="font-semibold text-gray-500">Actor:</span> {selectedAuditItem.actor_name} ({selectedAuditItem.actor_email || "-"})</div>
              <div><span className="font-semibold text-gray-500">IP:</span> <span className="font-mono">{selectedAuditItem.ip_address || "-"}</span></div>
              <div><span className="font-semibold text-gray-500">User Agent:</span> <span className="text-gray-600 break-all">{selectedAuditItem.user_agent || "-"}</span></div>
              {selectedAuditItem.metadata && (
                <div>
                  <span className="font-semibold text-gray-500 block mb-1">Metadata:</span>
                  <pre className="p-3 rounded-xl bg-gray-50 border border-gray-200 text-[11px] overflow-x-auto">
                    {JSON.stringify(selectedAuditItem.metadata, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
