import { OpenMeteoProvider } from "../../providers/weather/open-meteo.provider.js";
const provider = new OpenMeteoProvider();
export function getWeather(location: string, days = 2) { return provider.getForecast(location, days); }
