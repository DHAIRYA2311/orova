import React, { createContext, useContext, useState, type ReactNode } from "react";

interface LoadingContextType {
  isAppReady: boolean;
  setAppReady: (ready: boolean) => void;
}

const LoadingContext = createContext<LoadingContextType | undefined>(undefined);

export function LoadingProvider({ children }: { children: ReactNode }) {
  // Always ready immediately so SSR and initial client paint never hide text
  const [isAppReady, setAppReady] = useState(true);

  return (
    <LoadingContext.Provider value={{ isAppReady, setAppReady }}>
      {children}
    </LoadingContext.Provider>
  );
}

export function useLoading() {
  const context = useContext(LoadingContext);
  if (context === undefined) {
    throw new Error("useLoading must be used within a LoadingProvider");
  }
  return context;
}
