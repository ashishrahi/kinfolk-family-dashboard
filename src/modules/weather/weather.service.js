import { ApiError } from "@/errors/api-error";

const weatherConditions = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  56: "Freezing drizzle",
  57: "Heavy freezing drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  66: "Freezing rain",
  67: "Heavy freezing rain",
  71: "Slight snow",
  73: "Moderate snow",
  75: "Heavy snow",
  77: "Snow grains",
  80: "Rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  85: "Snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with hail",
  99: "Severe thunderstorm with hail",
};

function configuredLocation() {
  const latitude = process.env.WEATHER_LATITUDE?.trim();
  const longitude = process.env.WEATHER_LONGITUDE?.trim();
  if (!latitude && !longitude) return null;
  if (!latitude || !longitude) {
    throw new ApiError(503, "Both weather coordinates must be configured.", "WEATHER_LOCATION_INVALID");
  }
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
    throw new ApiError(503, "Weather location configuration is invalid.", "WEATHER_LOCATION_INVALID");
  }
  return {
    latitude: lat,
    longitude: lon,
    label: process.env.WEATHER_LOCATION?.trim() || "Configured family location",
  };
}

export async function getCurrentWeather() {
  const location = configuredLocation();
  if (!location) return { status: "unavailable", reason: "location_not_configured" };

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(location.latitude));
  url.searchParams.set("longitude", String(location.longitude));
  url.searchParams.set("current", "temperature_2m,weather_code");
  url.searchParams.set("temperature_unit", "celsius");

  let response;
  try {
    response = await fetch(url, { next: { revalidate: 900 } });
  } catch {
    throw new ApiError(502, "Weather provider is unavailable.", "WEATHER_PROVIDER_UNAVAILABLE");
  }
  if (!response.ok) throw new ApiError(502, "Weather provider is unavailable.", "WEATHER_PROVIDER_UNAVAILABLE");

  const result = await response.json();
  const temperatureC = result?.current?.temperature_2m;
  const weatherCode = result?.current?.weather_code;
  if (!Number.isFinite(temperatureC) || !Object.hasOwn(weatherConditions, weatherCode)) {
    throw new ApiError(502, "Weather provider returned invalid data.", "WEATHER_PROVIDER_INVALID");
  }

  return {
    status: "available",
    location: location.label,
    condition: weatherConditions[weatherCode],
    temperatureC: Math.round(temperatureC),
  };
}
