import Event from "@/models/Event";
import Expense from "@/models/Expense";
import { ApiError } from "@/errors/api-error";
import { requireRole } from "@/middleware/authorize";
import {
  assertAssigneeBelongsToFamily, assertEventBelongsToFamily, assertFamilyMemberBelongsToFamily,
  requireFamilyMembership,
} from "@/middleware/family-access";
import { getResourceDefinition } from "@/modules/resources/resource-definitions";
import * as resourceRepository from "@/modules/resources/resource.repository";
import { parseObjectId } from "@/utils/pagination";

function validateTimeRange(values) {
  if (values.startTime && values.endTime && values.endTime <= values.startTime) {
    throw new ApiError(400, "endTime must be later than startTime", "INVALID_TIME_RANGE");
  }
}

async function validateRelationships(definition, familyId, values) {
  if (values.eventIds && definition.eventField) {
    await Promise.all(values.eventIds.map((eventId) => assertEventBelongsToFamily(eventId, familyId)));
  }
  if (definition.assignedField && values[definition.assignedField]) {
    await assertAssigneeBelongsToFamily(values[definition.assignedField], familyId);
  }
  if (definition.familyMemberField && values[definition.familyMemberField]) {
    await assertFamilyMemberBelongsToFamily(values[definition.familyMemberField], familyId);
  }
  if (definition.parentEventField) validateTimeRange(values);
}

export async function list(name, userId, query, parentEventId) {
  const definition = getResourceDefinition(name);
  const familyId = parseObjectId(query.familyId, "familyId");
  await requireFamilyMembership(userId, familyId);
  if (parentEventId) await assertEventBelongsToFamily(parentEventId, familyId);
  const eventFilterId = query.eventId || query.relatedEvent;
  if (eventFilterId && definition.eventField) await assertEventBelongsToFamily(eventFilterId, familyId);
  if (query.assignedTo && definition.assignedField) {
    await assertAssigneeBelongsToFamily(query.assignedTo, familyId);
  }
  if (query.familyMemberId && query.familyMemberId !== "unassigned" && definition.familyMemberField) {
    await assertFamilyMemberBelongsToFamily(query.familyMemberId, familyId);
  }
  const result = await resourceRepository.listDocuments(definition, familyId, query, parentEventId);
  return result;
}

export async function get(name, userId, familyIdValue, idValue, parentEventId) {
  const definition = getResourceDefinition(name);
  const familyId = parseObjectId(familyIdValue, "familyId");
  const id = parseObjectId(idValue);
  await requireFamilyMembership(userId, familyId);
  if (parentEventId) await assertEventBelongsToFamily(parentEventId, familyId);
  const document = await resourceRepository.findDocument(definition, familyId, id, parentEventId);
  return resourceRepository.ensureFound(document, name);
}

export async function create(name, userId, familyIdValue, values, parentEventId) {
  const definition = getResourceDefinition(name);
  const familyId = parseObjectId(familyIdValue, "familyId");
  await requireFamilyMembership(userId, familyId);
  if (parentEventId) await assertEventBelongsToFamily(parentEventId, familyId);
  await validateRelationships(definition, familyId, values);
  const documentValues = {
    ...values,
    familyId,
    ...(definition.parentEventField ? {
      [definition.parentEventField]: [...new Set([parentEventId, ...(values.eventIds || [])].filter(Boolean))],
    } : {}),
    ...(definition.createdBy ? { createdBy: userId } : {}),
  };
  return resourceRepository.insertDocument(definition, documentValues);
}

export async function update(name, userId, familyIdValue, idValue, values, parentEventId) {
  const definition = getResourceDefinition(name);
  const familyId = parseObjectId(familyIdValue, "familyId");
  const id = parseObjectId(idValue);
  await requireFamilyMembership(userId, familyId);
  if (parentEventId) await assertEventBelongsToFamily(parentEventId, familyId);
  const existing = resourceRepository.ensureFound(
    await resourceRepository.findDocument(definition, familyId, id, parentEventId),
    name,
  );
  const existingEventIds = [...new Set([
    ...(Array.isArray(existing.eventIds) ? existing.eventIds : []),
    existing.eventId,
    existing.relatedEvent,
  ].filter(Boolean).map(String))];
  const eventIds = values.eventIds ?? existingEventIds;
  let updateValues = values;
  const existingFamilyMemberId = existing[definition.familyMemberField]?._id
    || existing[definition.familyMemberField];
  if (definition.familyMemberField && values[definition.familyMemberField] == null && existingFamilyMemberId
    && await resourceRepository.isInactiveFamilyMember(familyId, existingFamilyMemberId)) {
    updateValues = { ...values };
    delete updateValues[definition.familyMemberField];
  }
  if (name === "shopping"
    && (values.shoppingType ?? existing.shoppingType) === "EVENT"
    && !eventIds.length) {
    throw new ApiError(400, "An event is required for event shopping", "EVENT_REQUIRED");
  }
  await validateRelationships(definition, familyId, values);
  if (name === "functions") {
    validateTimeRange({
      startTime: values.startTime ?? existing.startTime,
      endTime: values.endTime ?? existing.endTime,
    });
  }
  if (name === "events") {
    const startDate = values.startDate ?? existing.startDate;
    const endDate = values.endDate ?? existing.endDate;
    if (endDate && endDate < startDate) {
      throw new ApiError(400, "endDate must be on or after startDate", "INVALID_DATE_RANGE");
    }
  }
  const updated = await resourceRepository.updateDocument(definition, familyId, id, updateValues, parentEventId);
  return resourceRepository.ensureFound(updated, name);
}

export async function remove(name, userId, familyIdValue, idValue, parentEventId) {
  const definition = getResourceDefinition(name);
  const familyId = parseObjectId(familyIdValue, "familyId");
  const id = parseObjectId(idValue);
  await requireFamilyMembership(userId, familyId);
  if (parentEventId) await assertEventBelongsToFamily(parentEventId, familyId);
  const deactivated = await resourceRepository.deactivateDocument(definition, familyId, id, userId, parentEventId);
  return resourceRepository.ensureFound(deactivated, name);
}

export async function restore(name, userId, familyIdValue, idValue, parentEventId) {
  const definition = getResourceDefinition(name);
  const familyId = parseObjectId(familyIdValue, "familyId");
  const id = parseObjectId(idValue);
  await requireFamilyMembership(userId, familyId);
  if (parentEventId) await assertEventBelongsToFamily(parentEventId, familyId);
  const restored = await resourceRepository.restoreDocument(definition, familyId, id, parentEventId);
  return resourceRepository.ensureFound(restored, name);
}

export async function getBudgetSummary(userId, familyIdValue, eventIdValue) {
  const familyId = parseObjectId(familyIdValue, "familyId");
  const eventId = parseObjectId(eventIdValue, "eventId");
  await requireFamilyMembership(userId, familyId);
  const event = await Event.findOne({ _id: eventId, familyId, isActive: { $ne: false } }).select("_id budget").lean();
  if (!event) throw new ApiError(404, "Event not found in this family", "EVENT_NOT_FOUND");
  const categories = await resourceRepository.sumEventExpenses(Expense, familyId, eventId);
  return createBudgetSummary(event.budget, categories);
}

export async function requireFamilyOwner(userId, familyId) {
  const { membership } = await requireFamilyMembership(userId, familyId);
  return requireRole(membership, ["OWNER"]);
}

export function createBudgetSummary(estimatedBudget, categories) {
  const toCents = (amount) => Math.round((Number(amount) + Number.EPSILON) * 100);
  const categoryRows = categories.map((item) => ({
    category: item._id,
    total: toCents(item.total) / 100,
    count: item.count,
  }));
  const totalCents = categoryRows.reduce((total, item) => total + toCents(item.total), 0);
  const budgetCents = toCents(estimatedBudget);
  return {
    estimatedBudget: budgetCents / 100,
    totalExpenses: totalCents / 100,
    remainingAmount: (budgetCents - totalCents) / 100,
    categories: categoryRows,
  };
}
