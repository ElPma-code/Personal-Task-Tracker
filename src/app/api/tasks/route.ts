import { readJson, route } from "@/server/http";
import { createTask } from "@/server/repo";
import { taskCreate } from "@/lib/validators";

export const POST = route(async ({ req }) => createTask(await readJson(req, taskCreate)));
