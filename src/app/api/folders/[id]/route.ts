import { readJson, route } from "@/server/http";
import { deleteFolder, updateFolder } from "@/server/repo";
import { folderPatch } from "@/lib/validators";

type P = { id: string };

export const PATCH = route<P>(async ({ req, params }) => updateFolder(params.id, await readJson(req, folderPatch)));
export const DELETE = route<P>(({ params }) => deleteFolder(params.id));
