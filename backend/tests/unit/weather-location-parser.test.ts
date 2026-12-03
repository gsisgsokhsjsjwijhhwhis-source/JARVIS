import { describe, expect, it } from "vitest";
import { extractWeatherLocation } from "../../src/services/assistant/weather-location-parser.js";

describe("weather location extraction", () => {
  it("extracts a city before tomorrow", () => {
    expect(extractWeatherLocation("Will it rain in Bengaluru tomorrow?")).toBe("Bengaluru");
  });
  it("does not include a relative weekday in a city name", () => {
    expect(extractWeatherLocation("Weather in New Delhi next Monday")).toBe("New Delhi");
  });
  it("supports city and country names", () => {
    expect(extractWeatherLocation("What's the weather in Bengaluru, India this weekend?")).toBe("Bengaluru, India");
  });
  it("normalizes Bangalore to the geocoder's Bengaluru city name", () => {
    expect(extractWeatherLocation("What's today's weather in Bangalore?")).toBe("Bengaluru");
    expect(extractWeatherLocation("Weather in Bangalore, India today")).toBe("Bengaluru, India");
  });
  it("does not include a time phrase in the location", () => {
    expect(extractWeatherLocation("Weather for Mysuru tomorrow at 9 AM")).toBe("Mysuru");
  });
});
