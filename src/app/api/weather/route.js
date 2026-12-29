import { currentWeather } from "@/modules/weather/weather.controller";
import { apiHandler } from "@/utils/async-handler";

export const runtime = "nodejs";
export const GET = apiHandler(currentWeather);
