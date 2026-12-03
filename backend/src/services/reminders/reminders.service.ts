import { getPrismaClient } from "../../database/prisma.js";
import { AppError } from "../../utils/app-error.js";
import { assertExactlyOneReminderSchedule } from "../../utils/reminder-schedule.js";

type CreateInput = { title: string; description?: string | undefined; dueAt?: string | undefined; dueDate?: string | undefined; timeZone: string };
type UpdateInput = {
  title?: string | undefined;
  description?: string | null | undefined;
  dueAt?: string | null | undefined;
  dueDate?: string | null | undefined;
  timeZone?: string | undefined;
  status?: "PENDING" | "COMPLETED" | "CANCELLED" | undefined;
};

export async function listReminders(userId: string) {
  return getPrismaClient().reminder.findMany({
    where: { userId },
    orderBy: [{ dueAt: "asc" }, { dueDate: "asc" }, { createdAt: "desc" }],
    take: 100
  });
}
export async function createReminder(userId: string, input: CreateInput) {
  const dueAt = input.dueAt ? new Date(input.dueAt) : null;
  const dueDate = input.dueDate ? new Date(input.dueDate + "T00:00:00.000Z") : null;
  assertExactlyOneReminderSchedule(dueAt, dueDate);

  return getPrismaClient().reminder.create({
    data: {
      userId,
      title: input.title,
      ...(input.description !== undefined ? { description: input.description } : {}),
      dueAt,
      dueDate,
      timeZone: input.timeZone
    }
  });
}
export async function updateReminder(userId: string, id: string, input: UpdateInput) {
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.reminder.findFirst({
      where: { id, userId },
      select: { dueAt: true, dueDate: true }
    });
    if (!existing) throw new AppError(404, "REMINDER_NOT_FOUND", "The reminder was not found.");

    let nextDueAt = existing.dueAt;
    let nextDueDate = existing.dueDate;

    if (input.dueAt !== undefined) {
      nextDueAt = input.dueAt === null ? null : new Date(input.dueAt);
      if (input.dueAt !== null) nextDueDate = null;
    }
    if (input.dueDate !== undefined) {
      nextDueDate = input.dueDate === null ? null : new Date(input.dueDate + "T00:00:00.000Z");
      if (input.dueDate !== null) nextDueAt = null;
    }
    assertExactlyOneReminderSchedule(nextDueAt, nextDueDate);

    const data: {
      title?: string;
      description?: string | null;
      dueAt?: Date | null;
      dueDate?: Date | null;
      timeZone?: string;
      status?: "PENDING" | "COMPLETED" | "CANCELLED";
      completedAt?: Date | null;
    } = {};

    if (input.title !== undefined) data.title = input.title;
    if (input.description !== undefined) data.description = input.description;
    if (input.timeZone !== undefined) data.timeZone = input.timeZone;
    if (input.status !== undefined) {
      data.status = input.status;
      data.completedAt = input.status === "COMPLETED" ? new Date() : null;
    }
    if (input.dueAt !== undefined) {
      data.dueAt = input.dueAt === null ? null : new Date(input.dueAt);
      if (input.dueAt !== null) data.dueDate = null;
    }
    if (input.dueDate !== undefined) {
      data.dueDate = input.dueDate === null ? null : new Date(input.dueDate + "T00:00:00.000Z");
      if (input.dueDate !== null) data.dueAt = null;
    }

    await tx.reminder.update({ where: { id }, data });
    return tx.reminder.findFirstOrThrow({ where: { id, userId } });
  });
}
export async function deleteReminder(userId: string, id: string): Promise<void> {
  const result = await getPrismaClient().reminder.deleteMany({ where: { id, userId } });
  if (result.count !== 1) throw new AppError(404, "REMINDER_NOT_FOUND", "The reminder was not found.");
}

export async function listRemindersForLocalDay(userId: string, dayOffset: number, timeZone: string) {
  const { getDateInTimeZone, addDaysToDateOnly, localMidnightToUtc } = await import("../../utils/date-time.js");
  const targetDate = addDaysToDateOnly(getDateInTimeZone(new Date(), timeZone), dayOffset);
  const nextDate = addDaysToDateOnly(targetDate, 1);
  const start = localMidnightToUtc(targetDate, timeZone);
  const end = localMidnightToUtc(nextDate, timeZone);
  const dateOnly = new Date(targetDate + "T00:00:00.000Z");

  return getPrismaClient().reminder.findMany({
    where: {
      userId,
      status: "PENDING",
      OR: [
        { dueAt: { gte: start, lt: end } },
        { dueDate: dateOnly }
      ]
    },
    orderBy: [{ dueAt: "asc" }, { dueDate: "asc" }, { createdAt: "asc" }],
    take: 50
  });
}
