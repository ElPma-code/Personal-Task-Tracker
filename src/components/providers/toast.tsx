"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

type ToastOpts = { action?: string; onAction?: () => void };
type Toast = { id: number; message: string } & ToastOpts;
type ToastFn = (message: string, opts?: ToastOpts) => void;

const ToastContext = createContext<ToastFn>(() => {});
let seq = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), []);
  const toast = useCallback<ToastFn>(
    (message, opts = {}) => {
      const id = ++seq;
      setToasts((all) => [...all.slice(-3), { id, message, ...opts }]);
      setTimeout(() => dismiss(id), opts.action ? 7000 : 3500);
    },
    [dismiss],
  );
  return (
    <ToastContext value={toast}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            <p>{t.message}</p>
            {t.action ? (
              <button
                type="button"
                onClick={() => {
                  dismiss(t.id);
                  t.onAction?.();
                }}
              >
                {t.action}
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </ToastContext>
  );
}

export const useToast = () => useContext(ToastContext);
