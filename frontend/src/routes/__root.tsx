import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import heroImg from "@/assets/hero-ingredients.jpg";

import { AuthProvider } from "../contexts/AuthContext";
import { LoadingProvider } from "../contexts/LoadingContext";
import { Loader } from "../components/site/Loader";
import { ScrollToTop } from "../components/site/ScrollToTop";
import { PopupManager } from "../components/storefront/PopupManager";
import { TopProgressBar } from "../components/ui/TopProgressBar";
import { settingsApi } from "../api/settings";
import { MaintenanceScreen } from "../components/site/MaintenanceScreen";
import { VisitorTracker } from "../components/telemetry/VisitorTracker";
import { trackTelemetryError } from "../lib/telemetry";

function NotFoundComponent() {
  useEffect(() => {
    if (typeof window !== "undefined") {
      trackTelemetryError("not_found", {
        path: window.location.pathname + window.location.search,
        statusCode: 404,
        message: `404 Page Not Found: ${window.location.pathname}`,
      });
    }
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <p className="font-display text-8xl text-forest">404</p>
        <h2 className="mt-6 font-display text-3xl text-foreground">Page not found</h2>
        <p className="mt-3 text-sm text-muted-foreground">
          The page you're looking for has drifted off the field.
        </p>
        <div className="mt-8">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-full bg-foreground px-6 py-3 text-sm font-medium tracking-wide text-primary-foreground btn-lift"
          >
            Return home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
    if (typeof window !== "undefined") {
      trackTelemetryError("boundary_error", {
        path: window.location.pathname + window.location.search,
        statusCode: 500,
        message: error?.message || "Route render error",
        stack: error?.stack,
      });
    }
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-3xl text-foreground">This page didn't load</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Something went wrong on our end. Try refreshing or head back home.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            onClick={() => { router.invalidate(); reset(); }}
            className="rounded-full bg-foreground px-6 py-3 text-sm text-primary-foreground btn-lift"
          >
            Try again
          </button>
          <a
            href="/"
            className="rounded-full border border-border bg-background px-6 py-3 text-sm text-foreground btn-lift"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "OROVA — Pure, Premium Dehydrated Foods for Modern Kitchens" },
      {
        name: "description",
        content:
          "OROVA crafts premium dehydrated vegetables, fruit powders, herbs and seasonings — preserving nature's nutrition and flavor for modern kitchens.",
      },
      { name: "robots", content: "index, follow" },
      { name: "author", content: "OROVA" },
      { property: "og:site_name", content: "OROVA" },
      { property: "og:locale", content: "en_IN" },
      { property: "og:title", content: "OROVA — Pure, Premium Dehydrated Foods for Modern Kitchens" },
      {
        property: "og:description",
        content:
          "Premium dehydrated vegetables, fruit powders and herbs — crafted to preserve nature's nutrition, flavor and freshness.",
      },
      { property: "og:type", content: "website" },
      { property: "og:image", content: "/logo.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "OROVA — Pure, Premium Dehydrated Foods for Modern Kitchens" },
      {
        name: "twitter:description",
        content:
          "Premium dehydrated vegetables, fruit powders and herbs — crafted to preserve nature's nutrition, flavor and freshness.",
      },
      { name: "twitter:image", content: "/logo.png" },
      { name: "theme-color", content: "#FAF8F4" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;1,400&family=Manrope:wght@300;400;500;600;700&display=swap",
      },
      { rel: "preload", as: "image", href: heroImg, fetchPriority: "high" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootContent() {
  const routerState = useRouterState();
  const pathname = routerState.location.pathname;

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => {
      const data = await settingsApi.getSettings();
      try {
        if (typeof window !== 'undefined' && data) {
          window.localStorage.setItem('orova_settings', JSON.stringify(data));
        }
      } catch (e) {}
      return data;
    },
    initialData: () => {
      if (typeof window === 'undefined') return undefined;
      try {
        const cached = window.localStorage.getItem('orova_settings');
        return cached ? JSON.parse(cached) : undefined;
      } catch {
        return undefined;
      }
    },
    staleTime: 5 * 60 * 1000,
  });

  const isMaintenanceActive = Boolean(settings?.maintenance_mode);
  const isAdminOrAuth = pathname.startsWith('/admin') || pathname.startsWith('/login') || pathname.startsWith('/verify');

  if (isMaintenanceActive && !isAdminOrAuth) {
    return (
      <MaintenanceScreen
        title={settings?.maintenance_title}
        message={settings?.maintenance_message}
        supportEmail={settings?.support_email}
        supportPhone={settings?.support_phone}
        brandName={settings?.brand_name}
      />
    );
  }

  return (
    <>
      <VisitorTracker />
      <TopProgressBar />
      <Loader />
      <Outlet />
      <ScrollToTop />
      <PopupManager />
    </>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <LoadingProvider>
        <AuthProvider>
          <RootContent />
        </AuthProvider>
      </LoadingProvider>
    </QueryClientProvider>
  );
}
