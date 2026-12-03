import { z } from "zod";

const dateTimeWithOffset = z.iso.datetime({ offset: true });
const dateOnly = z.string().regex(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/).refine((value) => {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year!, month! - 1, day!);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month! - 1 && date.getUTCDate() === day;
}, "dueDate must be a real calendar date.");

function validTimeZone(value: string): boolean {
  try { new Intl.DateTimeFormat("en-US", { timeZone: value }); return true; }
  catch { return false; }
}
export const createReminderSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(1000).optional(),
  dueAt: dateTimeWithOffset.optional(),
  dueDate: dateOnly.optional(),
  timeZone: z.string().refine(validTimeZone, "A valid IANA timezone is required.").default("Asia/Kolkata")
}).refine((value) => Boolean(value.dueAt) !== Boolean(value.dueDate), {
  message: "Provide exactly one of dueAt or dueDate."
});
export const updateReminderSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  dueAt: dateTimeWithOffset.nullable().optional(),
  dueDate: dateOnly.nullable().optional(),
  timeZone: z.string().refine(validTimeZone).optional(),
  status: z.enum(["PENDING", "COMPLETED", "CANCELLED"]).optional()
})
  .refine((value) => !(value.dueAt && value.dueDate), {
    message: "Provide at most one of dueAt or dueDate."
  })
  .refine((value) => Object.keys(value).length > 0);
