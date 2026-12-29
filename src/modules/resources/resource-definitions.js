import FamilyMember from "@/models/FamilyMember";
import Event from "@/models/Event";
import Guest from "@/models/Guest";
import Expense from "@/models/Expense";
import Vendor from "@/models/Vendor";
import Task from "@/models/Task";
import ShoppingItem from "@/models/ShoppingItem";
import Reminder from "@/models/Reminder";
import EventFunction from "@/models/EventFunction";
import EventChecklistItem from "@/models/EventChecklistItem";
import EventScheduleItem from "@/models/EventScheduleItem";
import {
  EVENT_STATUSES, PAYMENT_STATUSES, REMINDER_STATUSES, RSVP_STATUSES,
  SHOPPING_STATUSES, SHOPPING_TYPES, TASK_PRIORITIES, TASK_STATUSES,
} from "@/config/constants";
import { resourceSchemas } from "@/modules/resources/resource.validation";
import { ApiError } from "@/errors/api-error";

const definitions = {
  familyMembers: {
    model: FamilyMember,
    schemas: resourceSchemas.familyMembers,
    searchFields: ["name", "relationship", "email", "phone"],
    sortFields: ["createdAt", "name", "dateOfBirth"],
    dateField: "dateOfBirth",
    filters: { relationship: null },
    familyOnly: true,
  },
  events: {
    model: Event,
    schemas: resourceSchemas.events,
    searchFields: ["title", "description", "location"],
    sortFields: ["createdAt", "title", "startDate", "status", "eventType"],
    dateField: "startDate",
    filters: { eventType: null, status: EVENT_STATUSES },
    createdBy: true,
  },
  guests: {
    model: Guest,
    schemas: resourceSchemas.guests,
    statusCounts: { field: "rsvpStatus", values: RSVP_STATUSES },
    searchFields: ["name", "phone", "email", "group"],
    sortFields: ["createdAt", "name", "rsvpStatus", "numberOfAttendees"],
    dateField: "createdAt",
    eventField: "eventIds",
    legacyEventField: "eventId",
    familyMemberField: "familyMemberId",
    searchAssociation: { field: "familyMemberId", model: FamilyMember, searchFields: ["name"] },
    filters: { eventId: null, rsvpStatus: RSVP_STATUSES, familyMemberId: null },
  },
  expenses: {
    model: Expense,
    schemas: resourceSchemas.expenses,
    searchFields: ["title", "category", "paidBy", "notes"],
    sortFields: ["createdAt", "date", "title", "amount", "paymentStatus"],
    dateField: "date",
    eventField: "eventIds",
    legacyEventField: "eventId",
    filters: { eventId: null, category: null, paymentStatus: PAYMENT_STATUSES },
  },
  vendors: {
    model: Vendor,
    schemas: resourceSchemas.vendors,
    searchFields: ["name", "category", "phone", "email", "address"],
    sortFields: ["createdAt", "name", "category", "amount", "paymentStatus"],
    dateField: "createdAt",
    eventField: "eventIds",
    legacyEventField: "eventId",
    filters: { eventId: null, category: null, paymentStatus: PAYMENT_STATUSES },
  },
  tasks: {
    model: Task,
    schemas: resourceSchemas.tasks,
    searchFields: ["title", "description"],
    sortFields: ["createdAt", "title", "dueDate", "priority", "status"],
    dateField: "dueDate",
    filters: { status: TASK_STATUSES, priority: TASK_PRIORITIES, assignedTo: null, eventId: null },
    legacyEventField: "relatedEvent",
    assignedField: "assignedTo",
    eventField: "eventIds",
    createdBy: true,
  },
  shopping: {
    model: ShoppingItem,
    schemas: resourceSchemas.shopping,
    searchFields: ["name", "category", "shoppingType", "notes"],
    sortFields: ["createdAt", "name", "category", "estimatedPrice", "status"],
    dateField: "createdAt",
    filters: { status: SHOPPING_STATUSES, category: null, shoppingType: SHOPPING_TYPES, assignedTo: null, eventId: null },
    assignedField: "assignedTo",
    eventField: "eventIds",
    legacyEventField: "relatedEvent",
  },
  reminders: {
    model: Reminder,
    schemas: resourceSchemas.reminders,
    searchFields: ["title", "description", "time"],
    sortFields: ["createdAt", "title", "date", "time", "status"],
    dateField: "date",
    filters: { status: REMINDER_STATUSES, eventId: null, assignedTo: null },
    assignedField: "assignedTo",
    eventField: "eventIds",
    legacyEventField: "relatedEvent",
    reminderPeriod: true,
  },
  functions: {
    model: EventFunction,
    schemas: resourceSchemas.functions,
    searchFields: ["name", "venue", "description"],
    sortFields: ["createdAt", "name", "date", "startTime"],
    dateField: "date",
    parentEventField: "eventIds",
    eventField: "eventIds",
    legacyEventField: "eventId",
    filters: { eventId: null },
  },
  checklist: {
    model: EventChecklistItem,
    schemas: resourceSchemas.checklist,
    searchFields: ["title", "description"],
    sortFields: ["createdAt", "title", "dueDate", "priority", "isCompleted"],
    dateField: "dueDate",
    parentEventField: "eventIds",
    eventField: "eventIds",
    legacyEventField: "eventId",
    filters: { priority: TASK_PRIORITIES, isCompleted: null, assignedTo: null },
    assignedField: "assignedTo",
  },
  schedule: {
    model: EventScheduleItem,
    schemas: resourceSchemas.schedule,
    searchFields: ["title", "description", "responsiblePerson"],
    sortFields: ["createdAt", "title", "time"],
    dateField: "createdAt",
    parentEventField: "eventIds",
    eventField: "eventIds",
    legacyEventField: "eventId",
    filters: { eventId: null },
  },
};

export function getResourceDefinition(name) {
  const definition = definitions[name];
  if (!definition) throw new ApiError(404, "API resource not found", "RESOURCE_NOT_FOUND");
  return definition;
}

export const resourceNames = Object.keys(definitions);
