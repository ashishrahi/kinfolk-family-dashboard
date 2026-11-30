import * as controller from "@/modules/families/families.controller";
import { apiHandler } from "@/utils/async-handler";

export const runtime = "nodejs";
export const GET = apiHandler(async (request, context) => {
  const { familyId } = await context.params;
  return controller.listMembers(request, familyId);
});
export const POST = apiHandler(async (request, context) => {
  const { familyId } = await context.params;
  return controller.addMember(request, familyId);
});
