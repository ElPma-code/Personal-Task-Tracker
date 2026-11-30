import { readJson, route } from "@/server/http";
import { createFolder } from "@/server/repo";
import { folderCreate } from "@/lib/validators";

export const POST = route(async ({ req }) => createFolder(await readJson(req, folderCreate)));
