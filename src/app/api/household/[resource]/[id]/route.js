import { householdItemRoutes } from "@/modules/household/household.routes";

export const runtime = "nodejs";
async function dispatch(method, request, context) {
  const { resource } = await context.params;
  return householdItemRoutes(resource)[method](request, context);
}
export const GET = (request, context) => dispatch("GET", request, context);
export const PATCH = (request, context) => dispatch("PATCH", request, context);
export const POST = (request, context) => dispatch("POST", request, context);
export const DELETE = (request, context) => dispatch("DELETE", request, context);
