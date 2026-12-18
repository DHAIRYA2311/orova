import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "@/lib/axios";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { CustomSelect } from "@/components/CustomSelect";
import {
  UserPlus,
  Users,
  ShieldCheck,
  Mail,
  Search,
  X,
  RefreshCw,
  CheckCircle2,
  XCircle,
  KeyRound,
  Edit3,
  Trash2,
  Send,
  Lock,
  Smartphone,
  Copy,
} from "lucide-react";

export const Route = createFileRoute("/admin/users/")({
  component: AdminUsersPage,
});

type RoleFilter = "all" | "admin" | "manager" | "staff" | "customer";

function getRoleBadgeClass(role: string) {
  switch (role) {
    case "admin":
      return "bg-[#541B2B]/10 text-[#541B2B] border-[#541B2B]/25";
    case "manager":
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    case "staff":
      return "bg-amber-50 text-amber-800 border-amber-200";
    default:
      return "bg-gray-100 text-gray-700 border-gray-200";
  }
}

function AdminUsersPage() {
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();

  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  // Add / Invite User Modal
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    name: "",
    email: "",
    phone: "",
    role: "staff",
    status: "active",
  });

  // Edit User Modal
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    email: "",
    phone: "",
    role: "staff",
    status: "active",
  });

  // Mobile Access Code Modal
  const [mobileCodeUser, setMobileCodeUser] = useState<any | null>(null);
  const [customMobileCode, setCustomMobileCode] = useState("");
  const [revealedMobileCode, setRevealedMobileCode] = useState<string | null>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["admin-users", roleFilter, statusFilter, search],
    queryFn: async () => {
      const res = await axios.get("/api/admin/users", {
        params: { role: roleFilter, status: statusFilter, search, per_page: 50 },
      });
      return res.data;
    },
  });

  const summary = data?.summary || {
    total_users: 0,
    active_users: 0,
    inactive_users: 0,
    pending_password: 0,
    by_role: { admin: 0, manager: 0, staff: 0, customer: 0 },
  };
  const users: any[] = data?.users?.data || [];

  const createMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await axios.post("/api/admin/users", payload);
      return res.data;
    },
    onSuccess: (res: any) => {
      toast.success(res.message || "User invited via email!");
      setIsAddOpen(false);
      setAddForm({ name: "", email: "", phone: "", role: "staff", status: "active" });
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (err: any) => {
      const errs = err?.response?.data?.errors;
      const firstErr = errs ? (Object.values(errs).flat()[0] as string) : null;
      toast.error(firstErr || err?.response?.data?.message || "Failed to create user.");
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: any }) => {
      const res = await axios.put(`/api/admin/users/${id}`, payload);
      return res.data;
    },
    onSuccess: (res: any) => {
      toast.success(res.message || "User updated.");
      setEditingUser(null);
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || "Failed to update user.");
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.patch(`/api/admin/users/${id}/toggle-status`);
      return res.data;
    },
    onSuccess: (res: any) => {
      toast.success(res.message || "Account status updated.");
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || "Could not change account status.");
    },
  });

  const resendInviteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.post(`/api/admin/users/${id}/resend-invite`);
      return res.data;
    },
    onSuccess: (res: any) => {
      toast.success(res.message || "Set-password email sent!");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || "Could not send password setup email.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.delete(`/api/admin/users/${id}`);
      return res.data;
    },
    onSuccess: (res: any) => {
      toast.success(res.message || "User deleted.");
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || "Failed to delete user.");
    },
  });

  const setMobileCodeMutation = useMutation({
    mutationFn: async ({ id, code }: { id: number; code?: string }) => {
      const res = await axios.post(`/api/admin/users/${id}/mobile-code`, code ? { code } : { generate: true });
      return res.data;
    },
    onSuccess: (res: any) => {
      setRevealedMobileCode(res.access_code || null);
      setCustomMobileCode("");
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success("Mobile access code updated!");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || "Could not update mobile access code.");
    },
  });

  const revokeMobileCodeMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.delete(`/api/admin/users/${id}/mobile-code`);
      return res.data;
    },
    onSuccess: (res: any) => {
      setRevealedMobileCode(null);
      setMobileCodeUser(null);
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success(res.message || "Mobile access code revoked.");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || "Could not revoke mobile access code.");
    },
  });

  const openEditModal = (u: any) => {
    setEditingUser(u);
    setEditForm({
      name: u.name || "",
      email: u.email || "",
      phone: u.phone || "",
      role: u.role || "customer",
      status: u.status || "active",
    });
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">User &amp; Role Management</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Add team members or customers by email — a private Set-Password link is emailed automatically (admins never see passwords).
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw className="w-3.5 h-3.5 text-gray-400" />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#541B2B] hover:bg-[#3f1320] text-white text-xs font-semibold transition-colors shadow-sm"
          >
            <UserPlus className="w-4 h-4" />
            <span>+ Add / Invite User</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-gray-500 font-medium">
            <span>Total Accounts</span>
            <Users className="w-4 h-4 text-[#541B2B]" />
          </div>
          <div className="text-2xl font-bold text-gray-900 mt-2 font-mono">{summary.total_users}</div>
          <p className="text-[11px] text-gray-400 mt-1">
            {summary.by_role?.admin ?? 0} Admin • {summary.by_role?.manager ?? 0} Mgr • {summary.by_role?.staff ?? 0} Staff
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-gray-500 font-medium">
            <span>Active Accounts</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-2 font-mono">{summary.active_users}</div>
          <p className="text-[11px] text-gray-400 mt-1">Allowed to sign in</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-gray-500 font-medium">
            <span>Inactive / Blocked</span>
            <XCircle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-bold text-rose-600 mt-2 font-mono">{summary.inactive_users}</div>
          <p className="text-[11px] text-gray-400 mt-1">Login &amp; API access suspended</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-gray-500 font-medium">
            <span>Pending Password Setup</span>
            <KeyRound className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-2 font-mono">{summary.pending_password}</div>
          <p className="text-[11px] text-gray-400 mt-1">Invited via email, awaiting setup</p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-4 shadow-2xs space-y-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-gray-100 text-xs">
          {[
            { id: "all", label: "All Roles", count: summary.total_users },
            { id: "admin", label: "Admin", count: summary.by_role?.admin ?? 0 },
            { id: "manager", label: "Manager", count: summary.by_role?.manager ?? 0 },
            { id: "staff", label: "Staff", count: summary.by_role?.staff ?? 0 },
            { id: "customer", label: "Customer", count: summary.by_role?.customer ?? 0 },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRoleFilter(tab.id as RoleFilter)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl font-semibold whitespace-nowrap transition-colors ${
                roleFilter === tab.id
                  ? "bg-neutral-900 text-white"
                  : "text-gray-500 hover:text-gray-900 hover:bg-gray-50"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  roleFilter === tab.id ? "bg-neutral-700 text-white" : "bg-gray-100 text-gray-600"
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Name, Email, Phone, or Customer ID..."
              className="w-full pl-9 pr-8 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-[#541B2B]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="w-full sm:w-44">
            <CustomSelect
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </CustomSelect>
          </div>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/50 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                <th className="py-3 px-4">User &amp; Email</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Password Status</th>
                <th className="py-3 px-4">Active / Inactive</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-gray-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-gray-300" />
                    Loading users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-gray-400">
                    <Users className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                    <p className="font-semibold text-gray-700">No users matched your filters</p>
                  </td>
                </tr>
              ) : (
                users.map((u: any) => {
                  const isSelf = Number(currentUser?.id) === Number(u.id);
                  const isActive = u.status === "active";

                  return (
                    <tr key={u.id} className="hover:bg-gray-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-[#F5EFE5] text-[#541B2B] font-bold text-xs flex items-center justify-center border border-[#e6dac8] shrink-0">
                            {u.name ? u.name[0].toUpperCase() : "U"}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-gray-900">{u.name}</span>
                              {isSelf && (
                                <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 text-[9px] font-bold">
                                  YOU
                                </span>
                              )}
                              {u.customer_code && (
                                <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 font-mono text-[10px]">
                                  {u.customer_code}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-gray-500 font-mono">{u.email}</p>
                            {u.phone && <p className="text-[10px] text-gray-400 font-mono">{u.phone}</p>}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase border ${getRoleBadgeClass(
                            u.role
                          )}`}
                        >
                          <ShieldCheck className="w-3 h-3" />
                          <span>{u.role}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        {u.has_password_set ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <Lock className="w-3 h-3" />
                            <span>Password Set (Private)</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            <Mail className="w-3 h-3" />
                            <span>Pending User Setup</span>
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          disabled={isSelf || toggleStatusMutation.isPending}
                          onClick={() => toggleStatusMutation.mutate(u.id)}
                          title={isSelf ? "Cannot deactivate your own signed-in account" : "Toggle Active / Inactive"}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-bold border transition-all disabled:opacity-50 ${
                            isActive
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                              : "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isActive ? "bg-emerald-500" : "bg-rose-500"
                            }`}
                          />
                          <span>{isActive ? "Active" : "Inactive"}</span>
                        </button>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {(u.role === "admin" || u.role === "manager") && (
                            <button
                              type="button"
                              onClick={() => {
                                setMobileCodeUser(u);
                                setCustomMobileCode("");
                                setRevealedMobileCode(null);
                              }}
                              title="Manage Expo Mobile App Access Code"
                              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1 ${
                                u.has_mobile_code
                                  ? "border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100"
                                  : "border-gray-200 hover:border-[#541B2B]/40 hover:bg-[#F5EFE5]/50 text-gray-700"
                              }`}
                            >
                              <Smartphone className="w-3 h-3" />
                              <span>{u.has_mobile_code ? `App ${u.mobile_code_hint || "Code"}` : "Set App Code"}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={resendInviteMutation.isPending}
                            onClick={() => resendInviteMutation.mutate(u.id)}
                            title="Email Set-Password Link"
                            className="px-2.5 py-1.5 rounded-xl border border-gray-200 hover:border-[#541B2B]/40 hover:bg-[#F5EFE5]/50 text-[11px] font-semibold text-gray-700 inline-flex items-center gap-1"
                          >
                            <Send className="w-3 h-3 text-[#541B2B]" />
                            <span>{u.has_password_set ? "Send Reset Link" : "Resend Invite"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            title="Edit User Role & Info"
                            className="p-2 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-600"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          {!isSelf && (
                            <button
                              type="button"
                              disabled={deleteMutation.isPending}
                              onClick={() => {
                                if (window.confirm(`Remove user ${u.name} (${u.email})?`)) {
                                  deleteMutation.mutate(u.id);
                                }
                              }}
                              title="Delete User"
                              className="p-2 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Invite User Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-lg p-6 md:p-7 space-y-5">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-gray-900">Add / Invite System User</h3>
                <p className="text-xs text-gray-500">
                  Enter their email &amp; role. They will receive a private link to set their own password.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#F5EFE5]/80 border border-[#e6dac8] text-xs text-[#541B2B] flex items-start gap-2.5">
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Zero Password Exposure:</strong> No password is created or shown in Admin. Only the invited user receives and sets their password via email.
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate(addForm);
              }}
              className="space-y-4 text-xs"
            >
              <div className="space-y-1">
                <label className="font-bold text-gray-700 block">Full Name *</label>
                <input
                  type="text"
                  required
                  value={addForm.name}
                  onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                  placeholder="e.g. Rohan Sharma"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#541B2B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-gray-700 block">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={addForm.email}
                    onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                    placeholder="member@company.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#541B2B]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-gray-700 block">Mobile Phone (Optional)</label>
                  <input
                    type="tel"
                    value={addForm.phone}
                    onChange={(e) => setAddForm({ ...addForm, phone: e.target.value })}
                    placeholder="+91 98765 43210"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#541B2B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-gray-700 block">Assign Role *</label>
                  <CustomSelect
                    value={addForm.role}
                    onChange={(e) => setAddForm({ ...addForm, role: e.target.value })}
                    className="w-full"
                  >
                    <option value="admin">Admin (Full System Access)</option>
                    <option value="manager">Manager (Operations &amp; Admin)</option>
                    <option value="staff">Staff (Team Member)</option>
                    <option value="customer">Customer (Storefront Buyer)</option>
                  </CustomSelect>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-gray-700 block">Account Status</label>
                  <CustomSelect
                    value={addForm.status}
                    onChange={(e) => setAddForm({ ...addForm, status: e.target.value })}
                    className="w-full"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </CustomSelect>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="px-4 py-2 rounded-xl text-gray-500 font-semibold hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="px-5 py-2.5 rounded-xl bg-[#541B2B] hover:bg-[#3f1320] text-white font-bold inline-flex items-center gap-2 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{createMutation.isPending ? "Creating & Emailing..." : "Create User & Send Setup Email"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Role / Info / Status Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-md p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-base font-bold text-gray-900">Edit User Account</h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1 text-gray-400 hover:text-gray-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateMutation.mutate({ id: editingUser.id, payload: editForm });
              }}
              className="space-y-4 text-xs"
            >
              <div className="space-y-1">
                <label className="font-bold text-gray-700 block">Name *</label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-gray-700 block">Email *</label>
                <input
                  type="email"
                  required
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-gray-700 block">Phone</label>
                <input
                  type="tel"
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-gray-700 block">Role</label>
                  <CustomSelect
                    value={editForm.role}
                    onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                    className="w-full"
                  >
                    <option value="admin">Admin</option>
                    <option value="manager">Manager</option>
                    <option value="staff">Staff</option>
                    <option value="customer">Customer</option>
                  </CustomSelect>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-gray-700 block">Status</label>
                  <CustomSelect
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                    className="w-full"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </CustomSelect>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 rounded-xl text-gray-500 font-semibold hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateMutation.isPending}
                  className="px-5 py-2 rounded-xl bg-black text-white font-bold"
                >
                  {updateMutation.isPending ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Mobile Access Code Modal (Admin & Manager Only) */}
      {mobileCodeUser && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-md p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900">Expo App Access Code</h3>
                <p className="text-xs text-gray-500">
                  {mobileCodeUser.name} ({mobileCodeUser.role.toUpperCase()})
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileCodeUser(null);
                  setRevealedMobileCode(null);
                }}
                className="p-1 text-gray-400 hover:text-gray-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {revealedMobileCode ? (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3 text-center">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 block">
                  New Personal Access Code (Shown Once)
                </span>
                <div className="text-2xl font-mono font-bold tracking-[0.25em] text-gray-900 bg-white py-3 rounded-xl border border-emerald-200">
                  {revealedMobileCode}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(revealedMobileCode);
                    toast.success("Access code copied!");
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Access Code</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="p-3.5 rounded-2xl bg-[#F5EFE5]/80 border border-[#e6dac8] text-[#541B2B]">
                  Enter this personal code inside the <strong>OROVA Admin Expo Go app</strong> to sign in immediately without typing email or password.
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={setMobileCodeMutation.isPending}
                    onClick={() => setMobileCodeMutation.mutate({ id: mobileCodeUser.id })}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#541B2B] hover:bg-[#3f1320] text-white font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{setMobileCodeMutation.isPending ? "Generating..." : "Auto-Generate 6-Digit Code"}</span>
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (customMobileCode.trim().length < 6) {
                      toast.error("Access code must be at least 6 characters.");
                      return;
                    }
                    setMobileCodeMutation.mutate({ id: mobileCodeUser.id, code: customMobileCode.trim() });
                  }}
                  className="space-y-2 pt-2 border-t border-gray-100"
                >
                  <label className="font-bold text-gray-700 block">Or Set Custom Code (min 6 chars)</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customMobileCode}
                      onChange={(e) => setCustomMobileCode(e.target.value)}
                      placeholder="e.g. 482910 or ORO924"
                      className="flex-1 px-3.5 py-2 rounded-xl border border-gray-200 font-mono text-xs focus:outline-none focus:border-[#541B2B]"
                    />
                    <button
                      type="submit"
                      disabled={setMobileCodeMutation.isPending || customMobileCode.trim().length < 6}
                      className="px-4 py-2 rounded-xl bg-black text-white font-bold disabled:opacity-50"
                    >
                      Save
                    </button>
                  </div>
                </form>

                {mobileCodeUser.has_mobile_code && (
                  <div className="pt-2 border-t border-gray-100 flex justify-between items-center">
                    <span className="text-[11px] text-gray-500">
                      Current code: <strong className="font-mono">{mobileCodeUser.mobile_code_hint}</strong>
                    </span>
                    <button
                      type="button"
                      disabled={revokeMobileCodeMutation.isPending}
                      onClick={() => {
                        if (window.confirm(`Revoke mobile access code for ${mobileCodeUser.name}?`)) {
                          revokeMobileCodeMutation.mutate(mobileCodeUser.id);
                        }
                      }}
                      className="text-rose-600 font-bold hover:underline"
                    >
                      Revoke Code
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
