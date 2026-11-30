import { budgetSummary } from "@/modules/events/events.controller";
import { apiHandler } from "@/utils/async-handler";

export const runtime = "nodejs";
export const GET = apiHandler(async (request, context) => {
  const { eventId } = await context.params;
  return budgetSummary(request, eventId);
});
