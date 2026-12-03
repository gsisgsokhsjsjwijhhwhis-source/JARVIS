import { z } from "zod";
import { asyncHandler } from "../utils/async-handler.js";
import { requireUserId } from "../utils/auth-context.js";
import { createMemorySchema, updateMemorySchema } from "../validators/memory.schema.js";
import * as memoryService from "../services/memory/memory.service.js";

const idSchema = z.string().uuid();
export const listMemories = asyncHandler(async (req, res) => {
  const data = await memoryService.listMemories(requireUserId(req));
  res.status(200).json({ data, meta: { requestId: req.requestId } });
});
export const createMemory = asyncHandler(async (req, res) => {
  const input = createMemorySchema.parse(req.body);
  const data = await memoryService.createMemory(requireUserId(req), input);
  res.status(201).json({ data, meta: { requestId: req.requestId } });
});
export const updateMemory = asyncHandler(async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const input = updateMemorySchema.parse(req.body);
  const data = await memoryService.updateMemory(requireUserId(req), id, input);
  res.status(200).json({ data, meta: { requestId: req.requestId } });
});
export const deleteMemory = asyncHandler(async (req, res) => {
  await memoryService.deleteMemory(requireUserId(req), idSchema.parse(req.params.id));
  res.status(204).send();
});
