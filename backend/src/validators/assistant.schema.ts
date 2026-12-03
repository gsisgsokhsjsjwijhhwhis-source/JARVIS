import { z } from "zod";

export const assistantHistoryMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(2000)
});

export const assistantMessageSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  history: z.array(assistantHistoryMessageSchema).max(10).optional(),
  language: z.enum(["en", "hi", "kn"]).optional()
});
