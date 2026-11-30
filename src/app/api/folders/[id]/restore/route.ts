import { route } from "@/server/http";
import { restoreFolder } from "@/server/repo";

export const POST = route<{ id: string }>(({ params }) => restoreFolder(params.id));
