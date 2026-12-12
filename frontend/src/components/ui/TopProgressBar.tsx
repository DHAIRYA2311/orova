import { useEffect, useState } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { useIsFetching, useIsMutating } from '@tanstack/react-query';
import { subscribeToNetworkActivity } from '@/lib/axios';
import { OrovaSpinner } from './OrovaLoader';

export function TopProgressBar() {
  const routerState = useRouterState();
  const pathname = routerState.location.pathname || "";
  const isPortal = pathname.startsWith("/admin");
  const isNavigating = routerState.status === 'pending';
  const fetchingQueries = useIsFetching();
  const mutatingQueries = useIsMutating();
  const [axiosPending, setAxiosPending] = useState(0);

  useEffect(() => {
    return subscribeToNetworkActivity(setAxiosPending);
  }, []);

  const isMutating = mutatingQueries > 0;
  const isNetworkBusy = isPortal
    ? isNavigating || fetchingQueries > 0 || mutatingQueries > 0 || axiosPending > 0
    : isNavigating;

  const [progress, setProgress] = useState(0);
  const [barVisible, setBarVisible] = useState(false);
  const [pillVisible, setPillVisible] = useState(false);

  useEffect(() => {
    let t1: ReturnType<typeof setTimeout>;
    let t2: ReturnType<typeof setTimeout>;
    let t3: ReturnType<typeof setTimeout>;
    let pillTimer: ReturnType<typeof setTimeout>;
    let hideTimer: ReturnType<typeof setTimeout>;

    if (isNetworkBusy) {
      setBarVisible(true);
      setProgress((prev) => (prev > 20 ? prev : 28));
      t1 = setTimeout(() => setProgress(58), 160);
      t2 = setTimeout(() => setProgress(82), 420);
      t3 = setTimeout(() => setProgress(93), 850);
      // Only show bottom-right Fetching/Saving pill inside the Admin Portal
      if (isPortal) {
        pillTimer = setTimeout(() => setPillVisible(true), 200);
      } else {
        setPillVisible(false);
      }
    } else {
      setProgress(100);
      setPillVisible(false);
      hideTimer = setTimeout(() => {
        setBarVisible(false);
        setProgress(0);
      }, 280);
    }

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(pillTimer);
      clearTimeout(hideTimer);
    };
  }, [isNetworkBusy, isPortal]);

  return (
    <>
      {barVisible && (
        <div
          className="fixed top-0 left-0 right-0 z-[99999] pointer-events-none h-[3px] bg-transparent overflow-hidden"
          role="progressbar"
          aria-hidden={!barVisible}
        >
          <div
            className="h-full bg-gradient-to-r from-[#541B2B] via-[#EA580C] to-[#C8A96A] shadow-[0_0_12px_rgba(84,27,43,0.55)] transition-all duration-300 ease-out"
            style={{
              width: `${progress}%`,
              opacity: barVisible ? 1 : 0,
            }}
          />
        </div>
      )}

      {pillVisible && isPortal && (
        <div
          className="fixed bottom-5 right-5 z-[99998] pointer-events-none flex items-center gap-2.5 rounded-full bg-white/95 backdrop-blur-md border border-[#E2D9CC] px-4 py-2 shadow-xl animate-in fade-in slide-in-from-bottom-2 duration-200"
          role="status"
          aria-live="polite"
        >
          <OrovaSpinner size="sm" />
          <span className="text-xs font-semibold text-[#292929] tracking-tight">
            {isMutating ? 'Saving changes...' : isNavigating ? 'Loading view...' : 'Fetching data...'}
          </span>
        </div>
      )}
    </>
  );
}

export default TopProgressBar;
