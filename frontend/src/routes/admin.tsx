import { createFileRoute, Outlet, Link, useRouterState, useNavigate } from "@tanstack/react-router";
import { useState, useEffect, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "@/lib/axios";
import { settingsApi } from "@/api/settings";
import { resolveBrandIdentity } from "@/lib/idFormatters";
import { 
  LayoutDashboard, 
  Package, 
  Boxes,
  ShoppingCart, 
  Users, 
  MessageSquare, 
  Flame, 
  Archive, 
  Ticket, 
  Star, 
  BarChart3, 
  Truck, 
  Settings, 
  Search, 
  Menu, 
  X,
  LogOut,
  ChevronDown,
  Activity,
  UserCog,
  ShieldCheck
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import ActiveMachineDrawer from "@/components/admin/ActiveMachineDrawer";
import { GlobalSearchPalette } from "@/components/admin/GlobalSearchPalette";
import { PortalNotificationBell } from "@/components/admin/PortalNotificationBell";
import { buildSeoHead } from "@/lib/seo";

export const Route = createFileRoute("/admin")({
  head: () =>
    buildSeoHead({
      title: "Admin Portal — OROVA",
      description: "OROVA internal management portal.",
      path: "/admin",
      noindex: true,
    }),
  component: AdminLayout,
});

function AdminLayout() {
  const routerState = useRouterState();
  const pathname = routerState.location.pathname;
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchPaletteOpen, setIsSearchPaletteOpen] = useState(false);
  const { user, isLoading: authLoading, logout } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!authLoading && (!user || !["admin", "manager", "staff"].includes(user.role))) {
      navigate({ to: "/login", replace: true });
    }
  }, [authLoading, user, navigate]);

  const prefetchPortalData = useCallback((href: string) => {
    const silentGet = (url: string) => axios.get(url, { _silent: true } as any).then((r) => r.data);
    if (href === "/admin/dashboard") {
      queryClient.prefetchQuery({ queryKey: ["admin-dashboard-metrics"], queryFn: () => silentGet("/api/admin/dashboard"), staleTime: 30000 });
    } else if (href === "/admin/products") {
      queryClient.prefetchQuery({ queryKey: ["admin-products"], queryFn: () => silentGet("/api/admin/products?per_page=50"), staleTime: 45000 });
    } else if (href === "/admin/inventory") {
      queryClient.prefetchQuery({ queryKey: ["admin-inventory-overview"], queryFn: () => silentGet("/api/admin/inventory"), staleTime: 45000 });
    } else if (href === "/admin/orders") {
      queryClient.prefetchQuery({ queryKey: ["admin-orders", "all", "all", ""], queryFn: () => silentGet("/api/admin/orders?per_page=30"), staleTime: 30000 });
    } else if (href === "/admin/customers") {
      queryClient.prefetchQuery({ queryKey: ["admin-customers", "customers", ""], queryFn: () => silentGet("/api/admin/customers"), staleTime: 45000 });
    } else if (href === "/admin/security") {
      queryClient.prefetchQuery({ queryKey: ["admin-security-overview"], queryFn: () => silentGet("/api/admin/security/overview"), staleTime: 30000 });
    } else if (href === "/admin/settings") {
      queryClient.prefetchQuery({ queryKey: ["admin-settings"], queryFn: settingsApi.getAdminSettings, staleTime: 60000 });
    }
  }, [queryClient]);

  const { data: brandSettings } = useQuery({
    queryKey: ["settings"],
    queryFn: settingsApi.getSettings,
    staleTime: 60000,
  });
  const { brandName: portalBrandName, supportEmail: portalSupportEmail, logoUrl: portalLogoUrl } = resolveBrandIdentity(brandSettings);
  const portalSubtitle = brandSettings?.legal_name?.trim() || brandSettings?.support_email?.trim() || portalSupportEmail;

  useEffect(() => {
    setLogoLoadFailed(false);
  }, [portalLogoUrl]);

  // Global Cmd+K / Ctrl+K shortcut across Admin Portal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logout();
      queryClient.clear();
    } finally {
      setIsLoggingOut(false);
      navigate({ to: "/login", replace: true });
    }
  };

  const mainNav = [
    { name: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
    { name: "Product", href: "/admin/products", icon: Package },
    { name: "Order", href: "/admin/orders", icon: ShoppingCart },
    { name: "Customer", href: "/admin/customers", icon: Users },
    { name: "Message", href: "/admin/messages", icon: MessageSquare, badge: "3" },
  ];

  const productionNav = [
    { name: "Inventory", href: "/admin/inventory", icon: Boxes, exact: true },
    { name: "Dehydration Batches", href: "/admin/inventory/batches", icon: Flame },
    { name: "Raw Materials", href: "/admin/inventory/raw-materials", icon: Archive },
  ];

  const toolsNav = [
    { name: "Coupons", href: "/admin/promotions", icon: Ticket },
    { name: "Reviews", href: "/admin/reviews", icon: Star },
    { name: "Analytics", href: "/admin/reports", icon: BarChart3 },
    { name: "Shipping", href: "/admin/shipping", icon: Truck },
    { name: "Users & Roles", href: "/admin/users", icon: UserCog },
    { name: "Settings", href: "/admin/settings", icon: Settings },
  ];

  const getPageTitle = () => {
    if (pathname.includes("batches")) return "Dehydration Batches";
    if (pathname.includes("raw-materials")) return "Raw Materials";
    if (pathname === "/admin/inventory" || pathname === "/admin/inventory/") return "Inventory & Product Stock";
    if (pathname.includes("products")) return "Product";
    if (/\/admin\/orders\/\d+/.test(pathname)) return "Order Details";
    if (pathname.includes("orders")) return "Orders";
    if (pathname.includes("customers")) return "Customers";
    if (pathname.includes("promotions")) return "Coupons & Promotions";
    if (pathname.includes("reviews")) return "Customer Reviews";
    if (pathname.includes("reports")) return "Analytics & Reports";
    if (pathname.includes("shipping")) return "Shipping & Delivery";
    if (pathname.includes("security")) return "Security Panel";
    if (pathname.includes("telemetry")) return "Visitor Telemetry";
    if (pathname.includes("users")) return "User & Role Management";
    if (pathname.includes("settings")) return "Settings";
    return "Dashboard";
  };

  return (
    <div className="h-[100dvh] w-screen overflow-hidden flex bg-white">
      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar - Independent Scroll */}
      <aside className={`fixed inset-y-0 left-0 z-50 w-64 h-[100dvh] shrink-0 bg-white border-r border-gray-100 flex flex-col transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 ${
        sidebarOpen ? 'translate-x-0' : '-translate-x-full'
      }`}>
        {/* Top Brand Header */}
        <div className="h-20 shrink-0 flex items-center justify-between px-5 border-b border-gray-100">
          <div className="flex items-center gap-3 min-w-0">
            {!logoLoadFailed && portalLogoUrl ? (
              <div className="w-9 h-9 rounded-xl bg-white border border-gray-200/80 flex items-center justify-center p-1 shadow-2xs overflow-hidden shrink-0">
                <img
                  src={portalLogoUrl}
                  alt={portalBrandName}
                  onError={() => setLogoLoadFailed(true)}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-9 h-9 rounded-xl bg-black flex items-center justify-center text-white font-bold text-sm shadow-sm shrink-0">
                {(portalBrandName?.[0] || "O").toUpperCase()}.
              </div>
            )}
            <div className="leading-tight min-w-0">
              <span className="font-semibold text-sm text-gray-900 block truncate">{portalBrandName} Portal</span>
              <span className="text-[11px] text-gray-400 block truncate">{portalSubtitle}</span>
            </div>
          </div>
          <button 
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-gray-400 hover:text-gray-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Global Search (Click or Cmd/Ctrl + K) */}
        <div className="p-4 shrink-0">
          <button
            type="button"
            onClick={() => setIsSearchPaletteOpen(true)}
            className="w-full relative flex items-center pl-9 pr-12 py-2.5 rounded-xl bg-gray-50 border border-gray-200/80 text-xs text-gray-400 hover:bg-[#F5EFE5]/60 hover:border-[#541B2B]/40 hover:text-gray-700 transition-all text-left cursor-pointer"
          >
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <span className="truncate">Search SKU, Order, Inv...</span>
            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-medium text-gray-400 border border-gray-200 bg-white px-1.5 py-0.5 rounded-md font-mono">
              ⌘ K
            </span>
          </button>
        </div>

        {/* Nav List - Independent Vertical Scroll (Hidden Scrollbar) */}
        <div className="flex-1 px-3 space-y-6 overflow-y-auto pb-4 no-scrollbar">
          {/* MAIN MENU */}
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 px-3 mb-2">
              MAIN MENU
            </p>
            <div className="space-y-1">
              {mainNav.map((item) => {
                const isActive = pathname === item.href || (item.href !== '/admin/dashboard' && pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.name}
                    to={item.href}
                    onMouseEnter={() => prefetchPortalData(item.href)}
                    onClick={() => setSidebarOpen(false)}
                    className={`relative flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs transition-all ${
                      isActive
                        ? 'bg-orange-50/60 text-gray-900 font-semibold border border-orange-200/80 shadow-2xs'
                        : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50/60 font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <item.icon className={`w-4 h-4 ${isActive ? 'text-[#EA580C]' : 'text-gray-400'}`} />
                      <span>{item.name}</span>
                    </div>
                    {item.badge && (
                      <span className="text-[10px] font-medium text-gray-400">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* DEHYDRATION & INVENTORY */}
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 px-3 mb-2">
              DEHYDRATION & INVENTORY
            </p>
            <div className="space-y-1">
              {productionNav.map((item: any) => {
                const isActive = item.exact
                  ? (pathname === item.href || pathname === `${item.href}/`)
                  : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.name}
                    to={item.href}
                    onMouseEnter={() => prefetchPortalData(item.href)}
                    onClick={() => setSidebarOpen(false)}
                    className={`relative flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs transition-all ${
                      isActive
                        ? 'bg-orange-50/60 text-gray-900 font-semibold border border-orange-200/80 shadow-2xs'
                        : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50/60 font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <item.icon className={`w-4 h-4 ${isActive ? 'text-[#EA580C]' : 'text-gray-400'}`} />
                      <span>{item.name}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* TOOLS */}
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 px-3 mb-2">
              TOOLS
            </p>
            <div className="space-y-1">
              {toolsNav.map((item) => {
                const isActive = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.name}
                    to={item.href}
                    onMouseEnter={() => prefetchPortalData(item.href)}
                    onClick={() => setSidebarOpen(false)}
                    className={`relative flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs transition-all ${
                      isActive
                        ? 'bg-orange-50/60 text-gray-900 font-semibold border border-orange-200/80 shadow-2xs'
                        : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50/60 font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <item.icon className={`w-4 h-4 ${isActive ? 'text-[#EA580C]' : 'text-gray-400'}`} />
                      <span>{item.name}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom Dock: Security Panel, Visitor Telemetry (just above Log out) & Log out */}
        <div className="p-3 shrink-0 border-t border-gray-100 space-y-1">
          <Link
            to="/admin/security"
            onMouseEnter={() => prefetchPortalData("/admin/security")}
            onClick={() => setSidebarOpen(false)}
            className={`relative flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs transition-all ${
              pathname.startsWith("/admin/security")
                ? "bg-[#541B2B]/10 text-[#541B2B] font-bold border border-[#541B2B]/25 shadow-2xs"
                : "text-gray-600 hover:text-gray-900 hover:bg-gray-50 font-semibold"
            }`}
          >
            <div className="flex items-center gap-3">
              <ShieldCheck
                className={`w-4 h-4 ${
                  pathname.startsWith("/admin/security") ? "text-[#541B2B]" : "text-amber-600"
                }`}
              />
              <span>Security Panel</span>
            </div>
            <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
              Guard
            </span>
          </Link>

          <Link
            to="/admin/telemetry"
            onClick={() => setSidebarOpen(false)}
            className={`relative flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs transition-all ${
              pathname.startsWith("/admin/telemetry")
                ? "bg-[#541B2B]/10 text-[#541B2B] font-bold border border-[#541B2B]/25 shadow-2xs"
                : "text-gray-600 hover:text-gray-900 hover:bg-gray-50 font-semibold"
            }`}
          >
            <div className="flex items-center gap-3">
              <Activity
                className={`w-4 h-4 ${
                  pathname.startsWith("/admin/telemetry") ? "text-[#541B2B]" : "text-emerald-600"
                }`}
              />
              <span>Visitor Telemetry</span>
            </div>
            <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live
            </span>
          </Link>

          <button
            type="button"
            disabled={isLoggingOut}
            onClick={handleLogout}
            className="flex items-center gap-3 w-full px-3.5 py-2.5 rounded-xl text-xs text-rose-600 hover:bg-rose-50 font-medium transition-colors cursor-pointer disabled:opacity-60"
          >
            <LogOut className="w-4 h-4" />
            <span>{isLoggingOut ? "Signing out..." : "Log out"}</span>
          </button>
        </div>
      </aside>

      {/* Right Main Body - Independent Scroll */}
      <div className="flex-1 h-screen flex flex-col min-w-0 bg-white overflow-hidden">
        {/* Top Header - Fixed at Top */}
        <header className="h-20 shrink-0 px-8 flex items-center justify-between border-b border-gray-100 bg-white z-20">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-2xl font-bold text-gray-900">
              {getPageTitle()}
            </h1>
          </div>

          {/* Header Right Actions */}
          <div className="flex items-center gap-3">
            <PortalNotificationBell />

            <div className="h-6 w-px bg-gray-200 mx-1" />

            {/* User Avatar Pill */}
            <div className="flex items-center gap-3 pl-2">
              <div className="w-8 h-8 rounded-full bg-orange-100 text-[#EA580C] font-semibold text-xs flex items-center justify-center border border-orange-200">
                {user?.name ? user.name[0].toUpperCase() : 'A'}
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-semibold text-gray-900">{user?.name || 'OROVA Admin'}</p>
                <p className="text-[10px] text-gray-400 capitalize">{user?.role || 'Admin'}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Page Main Content - Independent Scrollable Area (Hidden Scrollbar) */}
        <main className="flex-1 overflow-y-auto p-6 md:p-8 bg-white no-scrollbar">
          <Outlet />
        </main>
      </div>

      {/* Global Active Machine Drawer (Pinned to right edge across all admin pages) */}
      <ActiveMachineDrawer />

      {/* Global Command Search Palette (Cmd+K / Sidebar Trigger) */}
      <GlobalSearchPalette
        isOpen={isSearchPaletteOpen}
        onClose={() => {
          setIsSearchPaletteOpen(false);
          setSearchQuery("");
        }}
        initialQuery={searchQuery}
      />
    </div>
  );
}
