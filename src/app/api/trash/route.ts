import { HttpError, readJson, route } from "@/server/http";
import { listTrash, purge } from "@/server/repo";
import { purgeInput } from "@/lib/validators";

export const GET = route(() => listTrash());

/** DELETE with { all: true } empties the trash; { items: [...] } removes just those, for good. */
export const DELETE = route(async ({ req }) => {
  const body = await readJson(req, purgeInput);
  if (body.all) return purge("all");
  if (!body.items?.length) throw new HttpError(400, "Say what to remove.");
  return purge(body.items);
});
