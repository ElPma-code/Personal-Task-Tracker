"use client";

import { createContext, useCallback, useContext, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Modal } from "@/components/ui/Modal";

export type AskField =
  | { kind: "text"; name: string; label: string; value?: string; required?: boolean }
  | { kind: "textarea"; name: string; label: string; value?: string; placeholder?: string }
  | { kind: "select"; name: string; label: string; value?: string; options: { value: string; label: string }[] };

export type AskOptions = {
  title: string;
  body?: ReactNode;
  fields?: AskField[];
  confirm: string;
  danger?: boolean;
};

type AskFn = (opts: AskOptions) => Promise<Record<string, string> | null>;
const AskContext = createContext<AskFn>(async () => null);

/** `await ask({...})` shows a small dialog and resolves with the field values, or null if cancelled. */
export function DialogProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<AskOptions | null>(null);
  const resolver = useRef<((v: Record<string, string> | null) => void) | null>(null);
  const titleId = useId();

  const ask = useCallback<AskFn>((opts) => {
    resolver.current?.(null);
    setCurrent(opts);
    return new Promise((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const finish = (value: Record<string, string> | null) => {
    resolver.current?.(value);
    resolver.current = null;
    setCurrent(null);
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
    finish(data);
  };

  return (
    <AskContext value={ask}>
      {children}
      <Modal open={!!current} onClose={() => finish(null)} labelledBy={titleId} size="small">
        {current ? (
          <form className="sheet small-form" onSubmit={submit}>
            <h2 id={titleId}>{current.title}</h2>
            {current.body ? <div className="small-body">{current.body}</div> : null}
            {current.fields?.map((f, i) => (
              <div className="field" key={f.name}>
                <label htmlFor={`ask-${f.name}`}>{f.label}</label>
                {f.kind === "text" ? (
                  <input
                    id={`ask-${f.name}`}
                    name={f.name}
                    defaultValue={f.value}
                    required={f.required !== false}
                    autoComplete="off"
                    autoFocus={i === 0}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                ) : f.kind === "textarea" ? (
                  <textarea id={`ask-${f.name}`} name={f.name} defaultValue={f.value} placeholder={f.placeholder} rows={5} autoFocus={i === 0} />
                ) : (
                  <select id={`ask-${f.name}`} name={f.name} defaultValue={f.value}>
                    {f.options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ))}
            <div className="row-end">
              <button type="button" className="ghost-btn" onClick={() => finish(null)}>
                Cancel
              </button>
              <button type="submit" className={current.danger ? "danger-btn" : "primary-btn"} autoFocus={!current.fields?.length}>
                {current.confirm}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>
    </AskContext>
  );
}

export const useAsk = () => useContext(AskContext);
