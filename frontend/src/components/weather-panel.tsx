"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CloudSun, Droplets, LoaderCircle, MapPin, RefreshCw, Wind } from "lucide-react";
import PageHeading from "@/components/page-heading";
import { apiFetch } from "@/lib/api-client";
import { celsiusToFahrenheit, formatDate } from "@/lib/format";
import type { Settings, WeatherCurrentResponse, WeatherForecastResponse } from "@/types/api";

const DEFAULT_LOCATION = "Bengaluru, India";

export default function WeatherPanel() {
  const [location, setLocation] = useState(DEFAULT_LOCATION);
  const [current, setCurrent] = useState<WeatherCurrentResponse | null>(null);
  const [forecast, setForecast] = useState<WeatherForecastResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [temperatureUnit, setTemperatureUnit] = useState<"CELSIUS" | "FAHRENHEIT">("CELSIUS");

  const loadWeatherFor = useCallback(async (city: string) => {
    const normalizedCity = city.trim();
    if (!normalizedCity) {
      setError("Enter a city to check its weather.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const query = "?location=" + encodeURIComponent(normalizedCity);
      const [now, days] = await Promise.all([
        apiFetch<WeatherCurrentResponse>("/api/v1/weather/current" + query),
        apiFetch<WeatherForecastResponse>("/api/v1/weather/forecast" + query + "&days=5")
      ]);
      setCurrent(now);
      setForecast(days);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Weather could not be loaded.");
      setCurrent(null);
      setForecast(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void apiFetch<Settings>("/api/v1/settings")
      .then((settings) => {
        if (!active) return;
        setTemperatureUnit(settings.temperatureUnit);
        const preferredCity = settings.preferredLocation?.trim() || DEFAULT_LOCATION;
        setLocation(preferredCity);
        void loadWeatherFor(preferredCity);
      })
      .catch(() => {
        if (!active) return;
        setLocation(DEFAULT_LOCATION);
        void loadWeatherFor(DEFAULT_LOCATION);
      });
    return () => { active = false; };
  }, [loadWeatherFor]);

  function submitWeather(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadWeatherFor(location);
  }

  const displayTemperature = (value: number) => Math.round(
    temperatureUnit === "CELSIUS" ? value : celsiusToFahrenheit(value)
  );
  const unitLabel = temperatureUnit === "CELSIUS" ? "°C" : "°F";

  return (
    <div>
      <PageHeading eyebrow="LIVE CONDITIONS" title="Weather" description="Current conditions and a short forecast. Weather loads automatically for your saved city." />
      <form className="surface-card weather-search" onSubmit={submitWeather}>
        <div className="field">
          <label htmlFor="weather-city">City or location</label>
          <input id="weather-city" value={location} onChange={event => setLocation(event.target.value)}
            placeholder="Enter a city, for example Bengaluru" maxLength={100} />
        </div>
        <button className="button button-primary" type="submit" disabled={loading}>
          {loading ? <LoaderCircle className="spin" size={16} /> : <RefreshCw size={15} />} Check weather
        </button>
      </form>
      {error && <div className="status-message status-message-error weather-error">{error}</div>}
      {loading && <div className="loading-row"><LoaderCircle className="spin" size={17} /> Retrieving weather information...</div>}

      {current && (
        <>
          <section className="weather-current surface-card">
            <div>
              <div className="eyebrow">CURRENT WEATHER</div>
              <h2><MapPin size={17} /> {current.location.name}{current.location.country ? ", " + current.location.country : ""}</h2>
              <div className="weather-condition">{current.current.condition}</div>
              <div className="weather-temperature">{displayTemperature(current.current.temperatureC)}<span>{unitLabel}</span></div>
              <div className="muted">Feels like {displayTemperature(current.current.feelsLikeC)}{unitLabel} · Updated {new Date(current.retrievedAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })} IST</div>
            </div>
            <div className="weather-metrics">
              <div className="weather-metric"><Droplets size={17} /><span>Humidity</span><strong>{current.current.humidityPercent}%</strong></div>
              <div className="weather-metric"><Wind size={17} /><span>Wind</span><strong>{current.current.windSpeedKmh} km/h</strong></div>
              <div className="weather-metric"><CloudSun size={17} /><span>Precipitation</span><strong>{current.current.precipitationMm} mm</strong></div>
            </div>
          </section>
          <div className="section-title-row"><div><h2>5-day outlook</h2><p>Forecast values can change as conditions update.</p></div></div>
          <div className="forecast-grid">
            {(forecast?.daily ?? []).map(day => (
              <div className="forecast-card" key={day.date}>
                <span>{formatDate(day.date)}</span>
                <CloudSun size={23} />
                <strong>{displayTemperature(day.maximumC)}{unitLabel} <span>/ {displayTemperature(day.minimumC)}{unitLabel}</span></strong>
                <small>{day.condition}</small>
                <small>{day.precipitationProbabilityPercent === null ? "Rain chance unavailable" : "Rain " + day.precipitationProbabilityPercent + "%"}</small>
              </div>
            ))}
          </div>
          <p className="provider-note">{current.source} · {current.attribution} · Retrieved {new Date(current.retrievedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</p>
        </>
      )}
      {!current && !loading && !error && (
        <div className="empty-state weather-empty"><CloudSun size={27} /><strong>Choose a location</strong><p>Enter a city above to load real current conditions and a forecast.</p></div>
      )}
    </div>
  );
}
