import { authenticate } from "@/middleware/authenticate";
import { getBudgetSummary } from "@/modules/resources/resource.service";
import { successResponse } from "@/utils/api-response";
import { parseObjectId } from "@/utils/pagination";

export async function budgetSummary(request, eventId) {
  const user = await authenticate(request);
  const familyId = parseObjectId(new URL(request.url).searchParams.get("familyId"), "familyId");
  const summary = await getBudgetSummary(user.id, familyId, eventId);
  return successResponse(summary, "Event budget summary fetched successfully");
}
