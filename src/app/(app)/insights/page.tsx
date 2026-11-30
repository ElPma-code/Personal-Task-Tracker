import type { Metadata } from "next";
import { InsightsView } from "@/components/insights/InsightsView";

// renders in the browser (see the (app) layout), so there's nothing for instant-navigation checks to inspect
export const instant = false;

export const metadata: Metadata = { title: "Insights" };

export default function InsightsPage() {
  return <InsightsView />;
}
