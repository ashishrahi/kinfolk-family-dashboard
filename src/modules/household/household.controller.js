import { z } from "zod";
import { ApiError } from "@/errors/api-error";
import { authenticate } from "@/middleware/authenticate";
import { assertSameOrigin } from "@/middleware/origin";
import { readJsonBody } from "@/middleware/validate-request";
import {
  create, createAttendanceBatch, get, getDashboard, getHouseholdSchema, getProjectSummary,
  list, remove, restoreService, update,
} from "@/modules/household/household.service";
import { householdListQuerySchema } from "@/modules/household/household.validation";
import { dateSchema } from "@/modules/resources/resource.validation";
import { successResponse } from "@/utils/api-response";
import { paginationMeta, parseObjectId } from "@/utils/pagination";

function parseFamilyId(request) {
  return parseObjectId(new URL(request.url).searchParams.get("familyId"), "familyId");
}

export async function listResource(name, request) {
  const user = await authenticate(request);
  const parsed = householdListQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams.entries()));
  if (!parsed.success) throw parsed.error;
  const query = parsed.data;
  const filters = {
    projects: { status: ["PLANNED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"], category: true },
    staff: { status: ["ACTIVE", "INACTIVE"] },
    assignments: { status: ["ACTIVE", "COMPLETED", "INACTIVE"] },
    attendance: { status: ["PRESENT", "ABSENT", "HALF_DAY", "LEAVE"] },
    materials: { category: true },
    expenses: { status: ["PENDING", "PARTIAL", "PAID"], category: ["LABOUR", "MATERIALS", "TRANSPORTATION", "EQUIPMENT", "CONTRACTOR", "OTHER"] },
  }[name] || {};
  const allStaffStatuses = name === "staff" && query.status === "ALL";
  if (query.status && !allStaffStatuses && (!filters.status || !filters.status.includes(query.status))) {
    throw new ApiError(400, "Unsupported status filter", "INVALID_FILTER");
  }
  if (query.category && !filters.category) throw new ApiError(400, "Unsupported category filter", "INVALID_FILTER");
  if (query.category && Array.isArray(filters.category) && !filters.category.includes(query.category)) {
    throw new ApiError(400, "Unsupported category filter", "INVALID_FILTER");
  }
  const result = await list(name, user.id, query);
  return successResponse(result.data, `${name} fetched successfully`, { meta: result.meta });
}

export async function getResource(name, request, id) {
  const user = await authenticate(request);
  return successResponse(await get(name, user.id, parseFamilyId(request), id), `${name} fetched successfully`);
}

export async function createResource(name, request) {
  assertSameOrigin(request);
  const user = await authenticate(request);
  const values = await readJsonBody(request, getHouseholdSchema(name, "create"));
  const result = await create(name, user.id, parseFamilyId(request), values);
  return successResponse(result, `${name} created successfully`, { status: 201 });
}

export async function updateResource(name, request, id) {
  assertSameOrigin(request);
  const user = await authenticate(request);
  const values = await readJsonBody(request, getHouseholdSchema(name, "update"));
  const result = await update(name, user.id, parseFamilyId(request), id, values);
  return successResponse(result, `${name} updated successfully`);
}

export async function removeResource(name, request, id) {
  assertSameOrigin(request);
  const user = await authenticate(request);
  await remove(name, user.id, parseFamilyId(request), id);
  return successResponse(null, "Record moved to inactive");
}

export async function restoreResource(name, request, id) {
  assertSameOrigin(request);
  const user = await authenticate(request);
  const result = await restoreService(name, user.id, parseFamilyId(request), id);
  return successResponse(result, "Record restored successfully");
}

export async function addAttendanceBatch(request) {
  assertSameOrigin(request);
  const user = await authenticate(request);
  const schema = z.array(getHouseholdSchema("attendance", "create")).min(1).max(100);
  const entries = await readJsonBody(request, schema);
  const result = await createAttendanceBatch(user.id, parseFamilyId(request), entries);
  return successResponse(result, "Attendance recorded successfully", { status: 201 });
}

const reportQuerySchema = z.object({
  familyId: z.string().regex(/^[a-f\d]{24}$/i),
  projectId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
}).strict().refine((value) => !value.from || !value.to || value.from <= value.to, {
  path: ["to"],
  message: "from must be before to",
});

export async function dashboard(request) {
  const user = await authenticate(request);
  const parsed = reportQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams.entries()));
  if (!parsed.success) throw parsed.error;
  const result = await getDashboard(user.id, parsed.data.familyId, {
    from: parsed.data.from, to: parsed.data.to, projectId: parsed.data.projectId,
  });
  return successResponse(result, "Household dashboard fetched successfully");
}

export async function projectSummary(request, id) {
  const user = await authenticate(request);
  const params = new URL(request.url).searchParams;
  const parsed = reportQuerySchema.safeParse({
    familyId: params.get("familyId"),
    projectId: id,
    ...(params.get("from") ? { from: params.get("from") } : {}),
    ...(params.get("to") ? { to: params.get("to") } : {}),
  });
  if (!parsed.success) throw parsed.error;
  const result = await getProjectSummary(user.id, parsed.data.familyId, id, {
    from: parsed.data.from, to: parsed.data.to,
  });
  return successResponse(result, "Project summary fetched successfully");
}
