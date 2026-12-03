import { asyncHandler } from "../utils/async-handler.js";
import { requireUserId } from "../utils/auth-context.js";
import { updateSettingsSchema } from "../validators/settings.schema.js";
import * as service from "../services/settings/settings.service.js";

export const getSettings = asyncHandler(async (req, res) => {
  const data = await service.getSettings(requireUserId(req));
  res.status(200).json({ data, meta: { requestId: req.requestId } });
});
export const updateSettings = asyncHandler(async (req, res) => {
  const input = updateSettingsSchema.parse(req.body);
  const data = await service.updateSettings(requireUserId(req), input);
  res.status(200).json({ data, meta: { requestId: req.requestId } });
});
