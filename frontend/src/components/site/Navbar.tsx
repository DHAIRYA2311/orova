import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Search, User, Heart, ShoppingBag, Menu, X, LogOut } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/hooks/use-cart";
import { useWishlist } from "@/hooks/use-wishlist";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { settingsApi } from "@/api/settings";
import { publicApi } from "@/api/public";

const links = [
  { to: "/", label: "Home" },
  { to: "/shop", label: "Shop" },
  { to: "/our-story", label: "Our Story" },
  { to: "/process", label: "Process" },
  { to: "/journal", label: "Journal" },
  { to: "/contact", label: "Contact" },
] as const;

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const { cartCount, isLoaded } = useCart();
  const { wishlistCount, isLoaded: wishlistLoaded } = useWishlist();
  const queryClient = useQueryClient();

  const prefetchShopCatalog = () => {
    queryClient.prefetchQuery({
      queryKey: ["public-products"],
      queryFn: publicApi.getProducts,
      staleTime: 60000,
    });
  };

  const [cachedSettings, setCachedSettings] = useState<any>(null);

  useEffect(() => {
    try {
      const item = window.localStorage.getItem('orova_settings');
      if (item) setCachedSettings(JSON.parse(item));
    } catch (e) {}
  }, []);

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: settingsApi.getSettings,
  });

  useEffect(() => {
    if (settings) {
      try {
        window.localStorage.setItem('orova_settings', JSON.stringify(settings));
        setCachedSettings(settings);
      } catch (e) {}
    }
  }, [settings]);

  const currentSettings = settings || cachedSettings;
  const showAnnouncement = String(currentSettings?.is_announcement_enabled) === 'true' && currentSettings?.announcement_text;
  const bgColorClass = currentSettings?.announcement_bg_color || 'bg-forest';
  const textColorClass = currentSettings?.announcement_text_color || 'text-primary-foreground';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      {showAnnouncement && (
        <div className={`fixed inset-x-0 top-0 z-[60] flex h-8 items-center overflow-hidden ${bgColorClass} ${textColorClass}`} style={bgColorClass.startsWith('bg-[#') ? { backgroundColor: bgColorClass.replace('bg-[', '').replace(']', '') } : {}}>
          <div className="flex animate-marquee whitespace-nowrap shrink-0 items-center">
            {[...Array(4)].map((_, i) => (
              <span key={`a-${i}`} className="mx-8 text-[11px] font-semibold uppercase tracking-[0.2em]">
                {currentSettings.announcement_text}
              </span>
            ))}
          </div>
          <div aria-hidden="true" className="flex animate-marquee whitespace-nowrap shrink-0 items-center">
            {[...Array(4)].map((_, i) => (
              <span key={`b-${i}`} className="mx-8 text-[11px] font-semibold uppercase tracking-[0.2em]">
                {currentSettings.announcement_text}
              </span>
            ))}
          </div>
        </div>
      )}
      <header
        className={`fixed inset-x-0 z-50 transition-all duration-500 ${
          showAnnouncement ? 'top-8' : 'top-0'
        } ${scrolled ? "glass" : "bg-transparent"}`}
      >
        <div className="container-x mx-auto flex h-16 items-center justify-between md:h-20">
          <Link to="/" className="flex shrink-0 items-center" aria-label={currentSettings?.brand_name || "OROVA"}>
            <img
              src={currentSettings?.logo_url || "/logo.png"}
              alt={currentSettings?.brand_name || "OROVA"}
              className="h-10 w-auto md:h-12 object-contain"
              width={48}
              height={48}
              fetchPriority="high"
            />
          </Link>

          <nav className="hidden items-center gap-8 lg:flex">
            {links.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                className="link-gold text-sm font-medium tracking-wide text-foreground/85 transition-colors hover:text-foreground"
                activeProps={{ className: "text-foreground" }}
              >
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1 md:gap-2">
            <button aria-label="Search" className="hidden rounded-full p-2 text-foreground/80 transition hover:bg-cream hover:text-foreground md:inline-flex">
              <Search className="h-[18px] w-[18px]" strokeWidth={1.5} />
            </button>
            
            {user && (user.role === 'admin' || user.role === 'manager' || user.role === 'staff') && (
              <Link to="/admin/dashboard" className="hidden rounded-full bg-gold/20 border border-gold/40 px-3 py-1.5 text-xs font-semibold text-foreground md:inline-flex items-center gap-1.5 hover:bg-gold/30 transition">
                <span className="w-2 h-2 rounded-full bg-gold animate-pulse"></span>
                Portal
              </Link>
            )}

            {user ? (
              <button onClick={logout} aria-label="Logout" title={`Logged in as ${user.name || user.email} (Logout)`} className="hidden rounded-full p-2 text-foreground/80 transition hover:bg-cream hover:text-foreground md:inline-flex">
                <LogOut className="h-[18px] w-[18px]" strokeWidth={1.5} />
              </button>
            ) : (
              <Link to="/login" aria-label="Login" className="hidden rounded-full p-2 text-foreground/80 transition hover:bg-cream hover:text-foreground md:inline-flex">
                <User className="h-[18px] w-[18px]" strokeWidth={1.5} />
              </Link>
            )}

            <Link to="/wishlist" aria-label="Wishlist" className="relative hidden rounded-full p-2 text-foreground/80 transition hover:bg-cream hover:text-foreground md:inline-flex">
              <Heart className="h-[18px] w-[18px]" strokeWidth={1.5} />
              {wishlistLoaded && wishlistCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 grid h-4 w-4 place-items-center rounded-full bg-rose-500 text-[10px] font-medium text-white">
                  {wishlistCount}
                </span>
              )}
            </Link>
            <Link to="/cart" aria-label="Cart" className="relative rounded-full p-2 text-foreground/80 transition hover:bg-cream hover:text-foreground">
              <ShoppingBag className="h-[18px] w-[18px]" strokeWidth={1.5} />
              {isLoaded && cartCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 grid h-4 w-4 place-items-center rounded-full bg-gold text-[10px] font-medium text-foreground">
                  {cartCount}
                </span>
              )}
            </Link>
            <Link
              to="/shop"
              onMouseEnter={prefetchShopCatalog}
              className="ml-2 hidden rounded-full bg-foreground px-5 py-2.5 text-xs font-medium tracking-widest text-primary-foreground uppercase btn-lift md:inline-flex"
            >
              Shop Now
            </Link>
            <button
              aria-label="Menu"
              className="rounded-full p-2 lg:hidden"
              onClick={() => setOpen(!open)}
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {open && (
          <div className="border-t border-border-soft bg-background/95 backdrop-blur-md lg:hidden">
            <nav className="container-x mx-auto flex flex-col py-4">
              {links.map((l) => (
                <Link
                  key={l.to}
                  to={l.to}
                  onClick={() => setOpen(false)}
                  className="py-3 font-display text-2xl text-foreground"
                >
                  {l.label}
                </Link>
              ))}
              <Link
                to="/shop"
                onClick={() => setOpen(false)}
                className="mt-4 inline-flex justify-center rounded-full bg-foreground px-5 py-3 text-xs font-medium uppercase tracking-widest text-primary-foreground"
              >
                Shop Now
              </Link>
            </nav>
          </div>
        )}
      </header>
    </>
  );
}
