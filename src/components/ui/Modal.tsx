"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Native <dialog> as a modal: focus trapping, Esc and the backdrop come from the browser. */
export function Modal({
  open,
  onClose,
  labelledBy,
  size = "large",
  children,
}: {
  open: boolean;
  onClose: () => void;
  labelledBy?: string;
  size?: "large" | "small";
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`modal modal-${size}`}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault();
        onCloseRef.current();
      }}
      onMouseDown={(e) => {
        if (e.target === ref.current) onCloseRef.current();
      }}
    >
      {open ? children : null}
    </dialog>
  );
}
