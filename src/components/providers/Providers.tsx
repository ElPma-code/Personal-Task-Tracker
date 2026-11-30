"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ToastProvider } from "./toast";
import { DialogProvider } from "./dialogs";
import { TaskDialogProvider } from "@/components/task/TaskDialog";

let browserClient: QueryClient | undefined;

function getQueryClient() {
  const make = () =>
    new QueryClient({
      defaultOptions: {
        queries: { refetchOnWindowFocus: true, retry: (count, err) => count < 2 && (err as { status?: number })?.status !== 401 },
      },
    });
  // keep server renders isolated, reuse one client in the browser
  if (typeof window === "undefined") return make();
  browserClient ??= make();
  return browserClient;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={getQueryClient()}>
      <ToastProvider>
        <DialogProvider>
          <TaskDialogProvider>{children}</TaskDialogProvider>
        </DialogProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
