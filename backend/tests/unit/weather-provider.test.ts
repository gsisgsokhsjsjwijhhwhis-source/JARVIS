import { afterEach, describe, expect, it, vi } from "vitest";
import { OpenMeteoProvider, weatherCodeToLabel } from "../../src/providers/weather/open-meteo.provider.js";

afterEach(() => vi.unstubAllGlobals());

describe("Open-Meteo weather code normalization", () => {
  it("maps clear sky", () => expect(weatherCodeToLabel(0)).toBe("Clear sky"));
  it("maps rain showers", () => expect(weatherCodeToLabel(80)).toBe("Rain showers"));
  it("maps thunderstorms", () => expect(weatherCodeToLabel(95)).toBe("Thunderstorm"));
});

describe("weather provider fallback", () => {
  it("uses wttr.in when Open-Meteo cannot be reached", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("upstream unavailable", { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        current_condition: [{
          temp_C: "25", FeelsLikeC: "26", humidity: "64", windspeedKmph: "8",
          precipMM: "0.0", weatherCode: "116", weatherDesc: [{ value: "Partly cloudy" }],
          observation_time: "11:00 AM", isdaytime: "yes"
        }],
        nearest_area: [{
          areaName: [{ value: "Bengaluru" }], country: [{ value: "India" }],
          region: [{ value: "Karnataka" }], latitude: "12.97", longitude: "77.59"
        }],
        weather: [{
          date: "2026-11-25", mintempC: "19", maxtempC: "27",
          hourly: [{ weatherCode: "116", weatherDesc: [{ value: "Partly cloudy" }], chanceofrain: "15" }]
        }]
      }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await new OpenMeteoProvider().getForecast("Bengaluru", 1);
    expect(result.source).toBe("wttr.in");
    expect(result.location.name).toBe("Bengaluru");
    expect(result.current.temperatureC).toBe(25);
    expect(result.daily[0]?.maximumC).toBe(27);
  });

  it("returns a clear service error when both free weather sources fail", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("unavailable", { status: 503 }))
      .mockResolvedValueOnce(new Response("unavailable", { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(new OpenMeteoProvider().getForecast("Mysuru", 1))
      .rejects.toMatchObject({ code: "WEATHER_PROVIDERS_UNAVAILABLE", statusCode: 503 });
  });
});
