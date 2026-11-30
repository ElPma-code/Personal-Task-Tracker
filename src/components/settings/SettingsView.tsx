"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, download } from "@/client/api";
import { keys, useSettingsInfo, useTrash } from "@/client/queries";
import { useAsk } from "@/components/providers/dialogs";
import { useToast } from "@/components/providers/toast";
import { ShortcutList } from "@/components/shell/ShortcutsHelp";
import { formatStamp } from "@/lib/dates";
import type { TrashItem } from "@/lib/domain";

export function SettingsView() {
  const qc = useQueryClient();
  const router = useRouter();
  const ask = useAsk();
  const toast = useToast();
  const { data: info } = useSettingsInfo();
  const { data: trash, isPending: trashLoading } = useTrash();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const refreshAll = () => qc.invalidateQueries();

  const restoreBackup = async (file: File) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      toast("That file isn't valid JSON. Pick a backup downloaded from this page.");
      return;
    }
    const t = (parsed as { tables?: { folders?: unknown[]; tasks?: unknown[] } })?.tables;
    if (!t?.folders || !t?.tasks) {
      toast("That file isn't a tracker backup. Pick a .json file downloaded from this page.");
      return;
    }
    const ok = await ask({
      title: "Restore this backup?",
      body: <p>It has {t.folders.length} folders and {t.tasks.length} tasks, and replaces everything here now, moods and focus history included.</p>,
      confirm: "Restore backup",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await api("/api/backup", { body: parsed });
      toast("Backup restored.");
      await refreshAll();
    } catch (e) {
      toast(e instanceof Error ? e.message : "The backup didn't restore.");
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    const ok = await ask({
      title: "Start over from the sheet data?",
      body: (
        <p>
          Every folder and task is replaced with the 179 tasks imported from your Google Sheet on 30 Nov 2026. Your moods and focus history stay. Download a
          backup first if you might want today&apos;s version back.
        </p>
      ),
      confirm: "Start over",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await api("/api/backup/reset", { method: "POST" });
      toast("Back to the sheet data.");
      await refreshAll();
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  };

  const restore = async (item: TrashItem) => {
    try {
      await api(`/api/${item.kind === "folder" ? "folders" : "tasks"}/${item.id}/restore`, { method: "POST" });
      toast(`Restored ${item.name}.`);
      refreshAll();
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't restore.");
    }
  };

  const purge = async (items: TrashItem[] | "all") => {
    const n = items === "all" ? trash?.length ?? 0 : items.length;
    const ok = await ask({
      title: items === "all" ? "Empty the trash?" : `Delete “${(items as TrashItem[])[0].name}” for good?`,
      body: <p>{items === "all" ? `${n} item${n === 1 ? "" : "s"} will be gone for good. This can't be undone.` : "This can't be undone."}</p>,
      confirm: items === "all" ? "Empty trash" : "Delete for good",
      danger: true,
    });
    if (!ok) return;
    await api("/api/trash", { method: "DELETE", body: items === "all" ? { all: true } : { items: items.map((i) => ({ kind: i.kind, id: i.id })) } });
    toast(items === "all" ? "Trash emptied." : "Deleted for good.");
    qc.invalidateQueries({ queryKey: keys.trash });
  };

  return (
    <div className="settings-view">
      <header className="page-head">
        <h1 className="page-title" data-text="Settings">
          Settings
        </h1>
      </header>

      <div className="settings-grid">
        <section className="panel" aria-labelledby="backupTitle">
          <h2 id="backupTitle">Backups</h2>
          <p className="section-note">
            Your tracker lives in a database on {info?.database === "Turso (hosted)" ? "Turso" : "this computer"}. Download a backup now and then.
          </p>
          <div className="stack">
            <button type="button" className="ghost-btn" onClick={() => download("/api/backup")}>
              Download a backup (.json)
            </button>
            <label className={`ghost-btn file-btn${busy ? " disabled" : ""}`}>
              Restore from a backup file
              <input
                type="file"
                accept=".json,application/json"
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) restoreBackup(f);
                }}
              />
            </label>
            <button type="button" className="danger-btn" disabled={busy} onClick={reset}>
              Start over from the Google Sheet data
            </button>
          </div>
        </section>

        <section className="panel" aria-labelledby="feedTitle">
          <h2 id="feedTitle">Deadlines in your calendar</h2>
          <p className="section-note">Subscribe once and your deadlines show up in Google Calendar or Apple Calendar, with reminders a day and a few hours before.</p>
          {info?.feedUrl ? (
            <>
              <div className="copy-row">
                <input readOnly value={info.feedUrl} aria-label="Calendar feed link" onFocus={(e) => e.currentTarget.select()} />
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(info.feedUrl!);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    } catch {
                      toast("Couldn't copy. Select the link and copy it yourself.");
                    }
                  }}
                >
                  {copied ? "Copied" : "Copy link"}
                </button>
              </div>
              <p className="hint">
                Calendar apps can only reach this link once the tracker is online (see the README). Until then, download the file and import it.
              </p>
            </>
          ) : (
            <p className="hint">Add ICS_TOKEN to your .env to get a subscribe link. Downloading works either way.</p>
          )}
          <button type="button" className="ghost-btn" onClick={() => download("/api/ics")}>
            Download deadlines (.ics)
          </button>
        </section>

        <section className="panel trash-panel" aria-labelledby="trashTitle">
          <h2 id="trashTitle">Trash</h2>
          <p className="section-note">Deleted folders and tasks wait here until you restore them or empty the trash.</p>
          {trashLoading ? (
            <p className="hint">Looking…</p>
          ) : trash?.length ? (
            <>
              <ul className="trash-list">
                {trash.map((item) => (
                  <li key={`${item.kind}-${item.id}`}>
                    <span className="h-main">
                      <span className="h-name">
                        {item.kind === "folder" ? <span className="sr-kind">Folder </span> : null}
                        {item.name}
                      </span>
                      <span className="h-sub">
                        {item.kind === "folder" ? `${item.taskCount} tasks, was in ${item.where}` : `from ${item.where}`}, deleted {formatStamp(item.deletedAt)}
                      </span>
                    </span>
                    <span className="trash-actions">
                      <button type="button" className="ghost-btn" onClick={() => restore(item)}>
                        Restore
                      </button>
                      <button type="button" className="text-btn danger-text" onClick={() => purge([item])}>
                        Delete for good
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
              <button type="button" className="danger-btn" onClick={() => purge("all")}>
                Empty trash
              </button>
            </>
          ) : (
            <p className="empty">The trash is empty.</p>
          )}
        </section>

        <section className="panel" aria-labelledby="accountTitle">
          <h2 id="accountTitle">You</h2>
          <p className="section-note">
            Times use {info?.timezone ?? "your timezone"}. To change your password, edit APP_PASSWORD in .env and restart; that also signs out every browser.
          </p>
          <button
            type="button"
            className="ghost-btn"
            onClick={async () => {
              await api("/api/auth/logout", { method: "POST" });
              qc.clear();
              router.replace("/login");
            }}
          >
            Sign out
          </button>
          <h3 className="shelf-title">Keyboard shortcuts</h3>
          <ShortcutList />
        </section>
      </div>
    </div>
  );
}
