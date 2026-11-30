import { route } from "@/server/http";
import { resetToSheet } from "@/server/repo";

export const POST = route(() => resetToSheet());
