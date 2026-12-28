import Event from "@/models/Event";
import Expense from "@/models/Expense";
import Task from "@/models/Task";
import ShoppingItem from "@/models/ShoppingItem";
import Reminder from "@/models/Reminder";
import EventChecklistItem from "@/models/EventChecklistItem";
import { ApiError } from "@/errors/api-error";
import { requireRole } from "@/middleware/authorize";
import {
  assertAssigneeBelongsToFamily, assertEventBelongsToFamily, requireFamilyMembership,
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
  if (values.eventId) await assertEventBelongsToFamily(values.eventId, familyId);
  if (values.relatedEvent) await assertEventBelongsToFamily(values.relatedEvent, familyId);
  if (definition.assignedField && values[definition.assignedField]) {
    await assertAssigneeBelongsToFamily(values[definition.assignedField], familyId);
  }
  if (definition.parentEventField) validateTimeRange(values);
}

export async function list(name, userId, query, parentEventId) {
  const definition = getResourceDefinition(name);
  const familyId = parseObjectId(query.familyId, "familyId");
  await requireFamilyMembership(userId, familyId);
  if (parentEventId) await assertEventBelongsToFamily(parentEventId, familyId);
  if (query.eventId && definition.eventField) await assertEventBelongsToFamily(query.eventId, familyId);
  if (query.relatedEvent && definition.relatedEventField) await assertEventBelongsToFamily(query.relatedEvent, familyId);
  if (query.assignedTo && definition.assignedField) {
    await assertAssigneeBelongsToFamily(query.assignedTo, familyId);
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
    ...(definition.parentEventField ? { [definition.parentEventField]: parentEventId } : {}),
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
  if (name === "shopping"
    && (values.shoppingType ?? existing.shoppingType) === "EVENT"
    && !(values.relatedEvent ?? existing.relatedEvent)) {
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
  const updated = await resourceRepository.updateDocument(definition, familyId, id, values, parentEventId);
  return resourceRepository.ensureFound(updated, name);
}

async function assertNoEventDependants(familyId, eventId) {
  const relatedModels = [
    ["guests", "eventId"], ["expenses", "eventId"], ["vendors", "eventId"],
    ["functions", "eventId"], ["checklist", "eventId"], ["schedule", "eventId"],
    ["tasks", "relatedEvent"], ["reminders", "relatedEvent"], ["shopping", "relatedEvent"],
  ];
  for (const [name, field] of relatedModels) {
    const definition = getResourceDefinition(name);
    if (await definition.model.exists({ familyId, [field]: eventId })) {
      throw new ApiError(409, "Remove the event's related records before deleting it", "EVENT_HAS_DEPENDENCIES");
    }
  }
}

async function assertNoFamilyMemberAssignments(familyId, memberId) {
  const assignmentModels = [Task, ShoppingItem, Reminder, EventChecklistItem];
  for (const model of assignmentModels) {
    if (await model.exists({ familyId, assignedTo: memberId })) {
      throw new ApiError(409, "Reassign this family member's tasks before deleting the profile", "FAMILY_MEMBER_HAS_ASSIGNMENTS");
    }
  }
}

export async function remove(name, userId, familyIdValue, idValue, parentEventId) {
  const definition = getResourceDefinition(name);
  const familyId = parseObjectId(familyIdValue, "familyId");
  const id = parseObjectId(idValue);
  await requireFamilyMembership(userId, familyId);
  if (parentEventId) await assertEventBelongsToFamily(parentEventId, familyId);
  resourceRepository.ensureFound(await resourceRepository.findDocument(definition, familyId, id, parentEventId), name);
  if (name === "events") await assertNoEventDependants(familyId, id);
  if (name === "familyMembers") await assertNoFamilyMemberAssignments(familyId, id);
  const deleted = await resourceRepository.deleteDocument(definition, familyId, id, parentEventId);
  return resourceRepository.ensureFound(deleted, name);
}

export async function getBudgetSummary(userId, familyIdValue, eventIdValue) {
  const familyId = parseObjectId(familyIdValue, "familyId");
  const eventId = parseObjectId(eventIdValue, "eventId");
  await requireFamilyMembership(userId, familyId);
  const event = await Event.findOne({ _id: eventId, familyId }).select("_id budget").lean();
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
