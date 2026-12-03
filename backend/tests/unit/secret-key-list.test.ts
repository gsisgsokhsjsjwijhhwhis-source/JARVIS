import { describe, expect, it } from "vitest";
import { parseSecretKeyList } from "../../src/config/secret-key-list.js";

describe("ElevenLabs secret key list configuration", () => {
  it("accepts comma-separated keys", () => {
    expect(parseSecretKeyList("key-a,key-b,key-c,key-d,key-e", undefined)).toEqual([
      "key-a", "key-b", "key-c", "key-d", "key-e"
    ]);
  });

  it("accepts newline-separated keys and trims whitespace", () => {
    expect(parseSecretKeyList(" key-a \n key-b \nkey-c ", undefined)).toEqual([
      "key-a", "key-b", "key-c"
    ]);
  });

  it("preserves compatibility with the legacy single-key setting", () => {
    expect(parseSecretKeyList(undefined, "legacy-key")).toEqual(["legacy-key"]);
  });

  it("deduplicates repeated keys without revealing their values", () => {
    expect(parseSecretKeyList("key-a,key-b,key-a", "key-b")).toEqual(["key-a", "key-b"]);
  });

  it("accepts an arbitrary number of unique keys without a hard-coded count limit", () => {
    const manyKeys = Array.from({ length: 250 }, (_, index) => "key-" + (index + 1));
    expect(parseSecretKeyList(manyKeys.join(","), undefined)).toEqual(manyKeys);
  });

  it("returns an empty immutable list when no key is configured", () => {
    const result = parseSecretKeyList(undefined, undefined);
    expect(result).toEqual([]);
    expect(Object.isFrozen(result)).toBe(true);
  });

  it("uses the configured key ring instead of adding the legacy key", () => {
    expect(parseSecretKeyList("a,b,c,d,e", "legacy"))
      .toEqual(["a", "b", "c", "d", "e"]);
  });
});
