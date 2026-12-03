import { asyncHandler } from "../utils/async-handler.js";
import { requireUserId } from "../utils/auth-context.js";
import { createOrUpdatePreferenceSchema, preferenceKeySchema } from "../validators/preference.schema.js";
import * as service from "../services/preferences/preferences.service.js";

export const listPreferences = asyncHandler(async (req, res) => {
  const data = await service.listPreferences(requireUserId(req));
  res.status(200).json({ data, meta: { requestId: req.requestId } });
});
export const setPreference = asyncHandler(async (req, res) => {
  const key = preferenceKeySchema.parse(req.params.key);
  const input = createOrUpdatePreferenceSchema.parse(req.body);
  const data = await service.setPreference(requireUserId(req), key, input.value);
  res.status(200).json({ data, meta: { requestId: req.requestId } });
});
export const deletePreference = asyncHandler(async (req, res) => {
  const key = preferenceKeySchema.parse(req.params.key);
  await service.deletePreference(requireUserId(req), key);
  res.status(204).send();
});
