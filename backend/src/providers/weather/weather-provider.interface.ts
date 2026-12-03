export interface WeatherLocation {
  name: string; admin1?: string; country?: string; latitude: number; longitude: number; timezone: string;
}
export interface WeatherCurrent {
  observedAt: string; temperatureC: number; feelsLikeC: number; humidityPercent: number;
  windSpeedKmh: number; precipitationMm: number; weatherCode: number; condition: string; isDay: boolean;
}
export interface WeatherDay {
  date: string; minimumC: number; maximumC: number; precipitationProbabilityPercent: number | null;
  weatherCode: number; condition: string;
}
export interface WeatherResult {
  location: WeatherLocation; current: WeatherCurrent; daily: WeatherDay[];
  source: "Open-Meteo" | "wttr.in"; retrievedAt: string; attribution: string;
}
export interface WeatherProvider { getForecast(location: string, days: number): Promise<WeatherResult>; }
