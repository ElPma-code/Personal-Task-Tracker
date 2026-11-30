import { route } from "@/server/http";
import { getWorkspace } from "@/server/repo";

export const GET = route(() => getWorkspace());
