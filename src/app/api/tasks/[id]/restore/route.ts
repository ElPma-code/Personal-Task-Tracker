import { route } from "@/server/http";
import { restoreTask } from "@/server/repo";

export const POST = route<{ id: string }>(({ params }) => restoreTask(params.id));
