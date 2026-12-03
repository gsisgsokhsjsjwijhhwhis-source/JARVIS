export function parseSecretKeyList(
  primary: string | undefined,
  legacy: string | undefined
): readonly string[] {
  // Prefer the new key ring. Use the legacy single key only when the key ring
  // is empty, preserving backward compatibility without adding an unexpected key.
  const source = primary?.trim() ? primary : legacy;
  const keys = [...new Set(
    (source ?? "")
      .split(/[\n,;]+/)
      .map((key) => key.trim())
      .filter(Boolean)
  )];

  // There is deliberately no application-level key-count limit. The practical
  // limit is the hosting platform's environment-variable size limit.
  return Object.freeze(keys);
}
