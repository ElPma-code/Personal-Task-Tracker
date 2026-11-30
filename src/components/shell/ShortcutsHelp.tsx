"use client";

import { Modal } from "@/components/ui/Modal";

export const SHORTCUTS: [string[], string][] = [
  [["/"], "Search tasks and folders"],
  [["Q"], "Quick add a task"],
  [["N"], "New task in the folder you're in"],
  [["T"], "Show or hide the focus candle"],
  [["G", "H"], "Go home (G then C: calendar, I: insights, S: settings)"],
  [["Ctrl", "Enter"], "Save the task you're editing"],
  [["Esc"], "Close a popup"],
  [["?"], "Show these shortcuts"],
];

export function ShortcutList() {
  return (
    <dl className="shortcuts">
      {SHORTCUTS.map(([keys, what]) => (
        <div key={what}>
          <dt>
            {keys.map((k, i) => (
              <span key={k}>
                {i ? " " : ""}
                <kbd>{k}</kbd>
              </span>
            ))}
          </dt>
          <dd>{what}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ShortcutsHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} labelledBy="shortcutsTitle" size="small">
      <div className="sheet small-form">
        <h2 id="shortcutsTitle">Keyboard shortcuts</h2>
        <ShortcutList />
        <div className="row-end">
          <button type="button" className="primary-btn" onClick={onClose} autoFocus>
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
}
