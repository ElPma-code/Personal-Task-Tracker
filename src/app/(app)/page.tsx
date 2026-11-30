import { HomeView } from "@/components/home/HomeView";

// renders in the browser (see the (app) layout), so there's nothing for instant-navigation checks to inspect
export const instant = false;

export default function HomePage() {
  return <HomeView />;
}
