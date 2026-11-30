import type { Metadata } from "next";
import { FolderView } from "@/components/folder/FolderView";

// renders in the browser (see the (app) layout), so there's nothing for instant-navigation checks to inspect
export const instant = false;

export const metadata: Metadata = { title: "Folder" };

export default function FolderPage() {
  return <FolderView />;
}
