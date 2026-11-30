import type { Metadata } from "next";
import { CalendarView } from "@/components/calendar/CalendarView";

// renders in the browser (see the (app) layout), so there's nothing for instant-navigation checks to inspect
export const instant = false;

export const metadata: Metadata = { title: "Calendar" };

export default function CalendarPage() {
  return <CalendarView />;
}
