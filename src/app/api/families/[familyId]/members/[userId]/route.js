import * as controller from "@/modules/families/families.controller";
import { apiHandler } from "@/utils/async-handler";

export const runtime = "nodejs";
export const DELETE = apiHandler(async (request, context) => {
  const { familyId, userId } = await context.params;
  return controller.removeMember(request, familyId, userId);
});
