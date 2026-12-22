"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Toaster } from "@/components/ui/Toast";
import { I18nProvider } from "./i18n";

export function AppProviders({ children }: { children: ReactNode }) {
  // Only in production: in development it would serve stale code
  useEffect(() => {
    if (process.env.NODE_ENV === "production") {
      void navigator.serviceWorker?.register("/sw.js").catch(() => undefined);
    }
  }, []);
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000 } } })
  );
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        {children}
        <Toaster />
      </I18nProvider>
    </QueryClientProvider>
  );
}
