import { useEffect } from "react";
import { useLoading } from "@/contexts/LoadingContext";

// Non-blocking loader: public storefront pages render text and content immediately without a full-screen splash delay
export function Loader() {
  const { isAppReady, setAppReady } = useLoading();

  useEffect(() => {
    if (!isAppReady) {
      setAppReady(true);
    }
  }, [isAppReady, setAppReady]);

  return null;
}

export default Loader;
