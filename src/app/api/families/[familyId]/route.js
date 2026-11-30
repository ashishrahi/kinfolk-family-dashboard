import * as controller from "@/modules/families/families.controller";
import { apiHandler } from "@/utils/async-handler";

export const runtime = "nodejs";
export const GET = apiHandler(async (request, context) => {
  const { familyId } = await context.params;
  return controller.get(request, familyId);
});
export const PATCH = apiHandler(async (request, context) => {
  const { familyId } = await context.params;
  return controller.update(request, familyId);
});
