import { authenticate } from "@/middleware/authenticate";
import { getCurrentWeather } from "@/modules/weather/weather.service";
import { successResponse } from "@/utils/api-response";

export async function currentWeather(request) {
  await authenticate(request);
  const weather = await getCurrentWeather();
  return successResponse(weather, "Current weather fetched successfully");
}
