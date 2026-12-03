import { afterEach, describe, expect, it, vi } from "vitest";
import { GoogleNewsRssProvider } from "../../src/providers/news/google-news-rss.provider.js";

afterEach(() => vi.unstubAllGlobals());

describe("Google News lookback for recent named cricket records", () => {
  it("searches a seven-day window for the Sooryavanshi 204 off 53 balls record", async () => {
    const feed = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0"><channel><title>Cricket News</title>
        <item>
          <title>Sooryavanshi hits 204 off 53 balls - Example Cricket News</title>
          <link>https://publisher.example/cricket/sooryavanshi-record</link>
          <description>Match report</description>
          <pubDate>Tue, 24 Nov 2026 12:00:00 GMT</pubDate>
        </item>
      </channel></rss>`;
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(feed, { status: 200, headers: { "content-type": "application/rss+xml" } })
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await new GoogleNewsRssProvider()
      .getLatest("Vaibhav Sooryavanshi 204 off 53 balls cricket", 5);

    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.searchParams.get("q")).toContain("when:7d");
    expect(result.articles[0]?.title).toContain("Sooryavanshi");
  });
});
