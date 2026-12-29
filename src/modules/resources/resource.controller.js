import { ApiError } from "@/errors/api-error";
import { authenticate } from "@/middleware/authenticate";
import { assertSameOrigin } from "@/middleware/origin";
import { readJsonBody } from "@/middleware/validate-request";
import { getResourceDefinition } from "@/modules/resources/resource-definitions";
import * as resourceService from "@/modules/resources/resource.service";
import { dateSchema, resourceListQuerySchema } from "@/modules/resources/resource.validation";
import { successResponse } from "@/utils/api-response";
import { paginationMeta, parseObjectId } from "@/utils/pagination";

function parseQuery(request, name, parentEventId) {
  const definition = getResourceDefinition(name);
  const parsed = resourceListQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams.entries()));
  if (!parsed.success) throw parsed.error;
  const query = parsed.data;
  const filters = definition.filters || {};
  const filterKeys = ["status", "category", "relationship", "eventType", "shoppingType", "rsvpStatus", "paymentStatus", "priority", "assignedTo", "eventId", "familyMemberId", "isCompleted"];
  for (const key of filterKeys) {
    if (query[key] !== undefined && !Object.hasOwn(filters, key)) {
      throw new ApiError(400, `${key} is not a supported filter for this resource`, "INVALID_FILTER");
    }
  }
  for (const [key, values] of Object.entries(filters)) {
    if (query[key] !== undefined && values && !values.includes(query[key])) {
      throw new ApiError(400, `Unsupported ${key} filter`, "INVALID_FILTER");
    }
  }
  if (query.sortBy && !definition.sortFields.includes(query.sortBy)) {
    throw new ApiError(400, "Unsupported sort field", "INVALID_SORT_FIELD");
  }
  if (query.eventId && (!definition.eventField || parentEventId)) {
    throw new ApiError(400, "eventId is not a supported filter for this resource", "INVALID_FILTER");
  }
  if (query.relatedEvent && !definition.eventField) throw new ApiError(400, "relatedEvent is not a supported filter for this resource", "INVALID_FILTER");
  if (query.assignedTo && !definition.assignedField) throw new ApiError(400, "assignedTo is not a supported filter for this resource", "INVALID_FILTER");
  if (query.familyMemberId && !definition.familyMemberField) {
    throw new ApiError(400, "familyMemberId is not a supported filter for this resource", "INVALID_FILTER");
  }
  if ((query.dateFrom || query.dateTo) && !definition.dateField) {
    throw new ApiError(400, "Date filtering is not supported for this resource", "INVALID_FILTER");
  }
  if (query.period && !definition.reminderPeriod) {
    throw new ApiError(400, "period is not a supported filter for this resource", "INVALID_FILTER");
  }
  if (query.period && query.status) {
    throw new ApiError(400, "Use either period or status when filtering reminders", "CONFLICTING_FILTERS");
  }
  if (query.dateFrom && !dateSchema.safeParse(query.dateFrom).success) {
    throw new ApiError(400, "Invalid dateFrom", "INVALID_DATE");
  }
  if (query.dateTo && !dateSchema.safeParse(query.dateTo).success) {
    throw new ApiError(400, "Invalid dateTo", "INVALID_DATE");
  }
  if (query.dateFrom && query.dateTo && new Date(query.dateFrom) > new Date(query.dateTo)) {
    throw new ApiError(400, "dateFrom must be before dateTo", "INVALID_DATE_RANGE");
  }
  return { ...query, sortBy: query.sortBy || "createdAt" };
}

function parseFamilyId(request) {
  return parseObjectId(new URL(request.url).searchParams.get("familyId"), "familyId");
}

export async function list(name, request, parentEventId) {
  const user = await authenticate(request);
  const query = parseQuery(request, name, parentEventId);
  const result = await resourceService.list(name, user.id, query, parentEventId);
  return successResponse(result.data, `${name} fetched successfully`, {
    meta: {
      ...paginationMeta({ page: query.page, limit: query.limit, total: result.total }),
      ...(result.summary ? { summary: result.summary } : {}),
    },
  });
}

export async function get(name, request, id, parentEventId) {
  const user = await authenticate(request);
  const familyId = parseFamilyId(request);
  const result = await resourceService.get(name, user.id, familyId, id, parentEventId);
  return successResponse(result, `${name} fetched successfully`);
}

export async function create(name, request, parentEventId) {
  assertSameOrigin(request);
  const user = await authenticate(request);
  const familyId = parseFamilyId(request);
  const definition = getResourceDefinition(name);
  const values = await readJsonBody(request, definition.schemas.create);
  const result = await resourceService.create(name, user.id, familyId, values, parentEventId);
  return successResponse(result, `${name} created successfully`, { status: 201 });
}

export async function update(name, request, id, parentEventId) {
  assertSameOrigin(request);
  const user = await authenticate(request);
  const familyId = parseFamilyId(request);
  const definition = getResourceDefinition(name);
  const values = await readJsonBody(request, definition.schemas.update);
  const result = await resourceService.update(name, user.id, familyId, id, values, parentEventId);
  return successResponse(result, `${name} updated successfully`);
}

export async function remove(name, request, id, parentEventId) {
  assertSameOrigin(request);
  const user = await authenticate(request);
  const familyId = parseFamilyId(request);
  await resourceService.remove(name, user.id, familyId, id, parentEventId);
  return successResponse(null, "Record moved to inactive");
}

export async function restore(name, request, id, parentEventId) {
  assertSameOrigin(request);
  const user = await authenticate(request);
  const familyId = parseFamilyId(request);
  const result = await resourceService.restore(name, user.id, familyId, id, parentEventId);
  return successResponse(result, "Record restored successfully");
}
