import { appTimezone, route } from "@/server/http";
import { folderWithTasks } from "@/server/repo";
import { folderCsv } from "@/server/exports";

export const GET = route<{ id: string }>(async ({ params }) => {
  const { folder, tasks } = await folderWithTasks(params.id);
  const name = folder.name.replace(/[^\w -]+/g, "").trim() || "folder";
  return new Response(folderCsv(folder, tasks, appTimezone()), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}.csv"`,
    },
  });
});
