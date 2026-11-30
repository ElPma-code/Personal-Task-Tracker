import type { Metadata } from "next";
import { SettingsView } from "@/components/settings/SettingsView";

// renders in the browser (see the (app) layout), so there's nothing for instant-navigation checks to inspect
export const instant = false;

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return <SettingsView />;
}
