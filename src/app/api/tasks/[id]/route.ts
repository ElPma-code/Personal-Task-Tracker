import { readJson, route } from "@/server/http";
import { deleteTask, updateTask } from "@/server/repo";
import { taskPatch } from "@/lib/validators";

type P = { id: string };

export const PATCH = route<P>(async ({ req, params }) => updateTask(params.id, await readJson(req, taskPatch)));
export const DELETE = route<P>(({ params }) => deleteTask(params.id));
