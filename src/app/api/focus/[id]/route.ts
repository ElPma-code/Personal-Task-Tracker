import { readJson, route } from "@/server/http";
import { finishFocus } from "@/server/repo";
import { focusPatch } from "@/lib/validators";

export const PATCH = route<{ id: string }>(async ({ req, params }) => {
  const { status } = await readJson(req, focusPatch);
  return finishFocus(params.id, status);
});
