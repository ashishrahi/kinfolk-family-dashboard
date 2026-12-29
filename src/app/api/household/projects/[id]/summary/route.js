import { apiHandler } from "@/utils/async-handler";
import { projectSummary } from "@/modules/household/household.controller";

export const runtime = "nodejs";
export const GET = apiHandler(async (request, context) => {
  const { id } = await context.params;
  return projectSummary(request, id);
});
