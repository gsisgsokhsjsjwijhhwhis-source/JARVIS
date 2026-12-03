import { z } from "zod";
import { asyncHandler } from "../utils/async-handler.js";
import { requireUserId } from "../utils/auth-context.js";
import { createWatchlistSchema } from "../validators/watchlist.schema.js";
import * as service from "../services/markets/watchlist.service.js";

const idSchema = z.string().uuid();
export const listWatchlist = asyncHandler(async (req, res) => {
  const data = await service.listWatchlist(requireUserId(req));
  res.status(200).json({ data, meta: { requestId: req.requestId } });
});
export const addWatchlistItem = asyncHandler(async (req, res) => {
  const input = createWatchlistSchema.parse(req.body);
  const data = await service.addWatchlistItem(requireUserId(req), input);
  res.status(201).json({ data, meta: { requestId: req.requestId } });
});
export const removeWatchlistItem = asyncHandler(async (req, res) => {
  await service.removeWatchlistItem(requireUserId(req), idSchema.parse(req.params.id));
  res.status(204).send();
});
