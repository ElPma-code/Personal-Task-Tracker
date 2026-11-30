import { z } from "zod";

const optionalText = (max = 200) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

const due = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/, "Use YYYY-MM-DD or YYYY-MM-DDTHH:mm")
  .nullish()
  .transform((v) => v ?? null);

export const checklistInput = z
  .array(
    z.object({
      id: z.string().optional(),
      text: z.string().trim().min(1).max(300),
      done: z.boolean().default(false),
    }),
  )
  .max(100);

const taskFields = {
  number: z.number().int().min(0).max(100000).nullish(),
  name: z.string().trim().min(1, "Give the task a name.").max(300),
  course: optionalText(),
  assignee: optionalText(),
  type: optionalText(),
  priority: optionalText(40),
  effort: optionalText(40),
  due,
  status: optionalText(60),
  description: optionalText(20000),
  attachment: optionalText(2000),
  checklist: checklistInput.optional(),
};

export const taskCreate = z.object({ folderId: z.string().min(1), ...taskFields });
export const taskPatch = z.object({ folderId: z.string().min(1), ...taskFields }).partial();

const link = z.object({ label: z.string().trim().min(1).max(80), url: z.url().max(2000) });

export const folderCreate = z.object({
  name: z.string().trim().min(1).max(120),
  parentId: z.string().nullish(),
  templateId: z.string().nullish(),
});

export const folderPatch = z
  .object({
    name: z.string().trim().min(1).max(120),
    parentId: z.string().nullable(),
    hue: z.number().int().min(0).max(360),
    links: z.array(link).max(20),
    columns: z
      .array(
        z.object({
          key: z.string(),
          label: z.string().trim().min(1).max(60).optional(),
          options: z.array(z.string().trim().min(1).max(120)).max(200).optional(),
        }),
      )
      .max(30),
  })
  .partial();

export const moodPut = z.object({ mood: z.number().int().min(0).max(4) });

export const focusStart = z.object({
  mode: z.enum(["focus", "rest"]),
  minutes: z.number().int().min(1).max(180),
  taskId: z.string().nullish(),
});

export const focusPatch = z.object({ status: z.enum(["completed", "cancelled"]) });

export const loginInput = z.object({ password: z.string().min(1).max(500) });

export const purgeInput = z.object({
  items: z.array(z.object({ kind: z.enum(["folder", "task"]), id: z.string() })).max(1000).optional(),
  all: z.boolean().optional(),
});
