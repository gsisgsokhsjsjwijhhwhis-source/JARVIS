import { getPrismaClient } from "../../database/prisma.js";
import { AppError } from "../../utils/app-error.js";

type MemoryCategory = "PERSONAL" | "PREFERENCE" | "GOAL" | "IMPORTANT_NOTE";

export async function listMemories(userId: string) {
  return getPrismaClient().memory.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: 100
  });
}
export async function createMemory(userId: string, input: { category: MemoryCategory; content: string }) {
  return getPrismaClient().memory.create({
    data: { userId, category: input.category, content: input.content, approvedAt: new Date() }
  });
}
export async function updateMemory(userId: string, id: string, input: { category?: MemoryCategory | undefined; content?: string | undefined }) {
  const data: { category?: MemoryCategory; content?: string } = {};
  if (input.category !== undefined) data.category = input.category;
  if (input.content !== undefined) data.content = input.content;
  const result = await getPrismaClient().memory.updateMany({ where: { id, userId }, data });
  if (result.count !== 1) throw new AppError(404, "MEMORY_NOT_FOUND", "The memory was not found.");
  return getPrismaClient().memory.findFirstOrThrow({ where: { id, userId } });
}
export async function deleteMemory(userId: string, id: string): Promise<void> {
  const result = await getPrismaClient().memory.deleteMany({ where: { id, userId } });
  if (result.count !== 1) throw new AppError(404, "MEMORY_NOT_FOUND", "The memory was not found.");
}
