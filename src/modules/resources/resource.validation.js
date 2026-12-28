import { z } from "zod";
import {
  EVENT_STATUSES, PAYMENT_STATUSES, REMINDER_STATUSES,
  RSVP_STATUSES, SHOPPING_STATUSES, TASK_PRIORITIES, TASK_STATUSES,
  SHOPPING_TYPES,
} from "@/config/constants";
import { objectIdSchema } from "@/utils/pagination";

function validDate(value) {
  if (Number.isNaN(Date.parse(value))) return false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;
  }
  return /^\d{4}-\d{2}-\d{2}T/.test(value);
}

export const dateSchema = z.string().refine(validDate, "Must be a valid ISO date or datetime")
  .transform((value) => new Date(value.length === 10 ? `${value}T12:00:00.000Z` : value));

const optionalEmail = z.string().trim().email().max(254).transform((value) => value.toLowerCase()).optional();
const optionalText = (max = 2000) => z.string().trim().max(max).optional();
const requiredText = (max = 160) => z.string().trim().min(2).max(max);
const optionalId = objectIdSchema.optional();
const eventIdsSchema = z.array(objectIdSchema).max(100).refine(
  (eventIds) => new Set(eventIds).size === eventIds.length,
  "Event associations must be unique",
);
const requiredEventIds = eventIdsSchema.min(1);
const optionalEventIds = eventIdsSchema.optional();
const optionalFamilyMemberId = objectIdSchema.nullable().optional();
const money = z.number().finite().min(0).max(100000000).refine(
  (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-8,
  "Amount can have at most two decimal places",
);
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

function updateSchema(createSchema) {
  return createSchema.partial().strict().refine((value) => Object.keys(value).length > 0, "At least one field must be provided");
}

function legacyEventAssociation(schema) {
  return z.preprocess((input) => {
    if (!input || typeof input !== "object" || Array.isArray(input)) return input;
    const { eventId, relatedEvent, ...values } = input;
    if (values.eventIds === undefined && (eventId || relatedEvent)) {
      values.eventIds = [eventId || relatedEvent];
    }
    return values;
  }, schema);
}

const familyMemberCreate = z.object({
  name: requiredText(120),
  relationship: z.string().trim().min(2).max(50),
  dateOfBirth: dateSchema.optional(),
  gender: optionalText(40),
  phone: optionalText(40),
  email: optionalEmail,
  avatar: z.string().url().max(500).optional(),
  notes: optionalText(),
}).strict();

const eventBase = z.object({
  title: requiredText(160),
  eventType: requiredText(60),
  description: optionalText(4000),
  startDate: dateSchema,
  endDate: dateSchema.optional(),
  location: optionalText(300),
  status: z.enum(EVENT_STATUSES).default("PLANNING"),
  budget: money.default(0),
}).strict();

const eventCreate = eventBase.refine((event) => !event.endDate || event.endDate >= event.startDate, {
  path: ["endDate"],
  message: "endDate must be on or after startDate",
});
const eventUpdate = updateSchema(eventBase).refine((event) => (
  !event.startDate || !event.endDate || event.endDate >= event.startDate
), {
  path: ["endDate"],
  message: "endDate must be on or after startDate",
});

const guestCreate = z.object({
  eventIds: requiredEventIds,
  familyMemberId: optionalFamilyMemberId,
  name: requiredText(120),
  phone: optionalText(40),
  email: optionalEmail,
  group: optionalText(100),
  numberOfAttendees: z.number().int().min(0).max(100).default(1),
  rsvpStatus: z.enum(RSVP_STATUSES).default("PENDING"),
  notes: optionalText(),
}).strict();

const expenseCreate = z.object({
  eventIds: requiredEventIds,
  title: requiredText(160),
  category: z.string().trim().min(2).max(60),
  amount: money,
  date: dateSchema,
  paymentStatus: z.enum(PAYMENT_STATUSES).default("PENDING"),
  paidBy: optionalText(120),
  notes: optionalText(),
}).strict();

const vendorCreate = z.object({
  eventIds: requiredEventIds,
  name: requiredText(160),
  category: requiredText(60),
  phone: optionalText(40),
  email: optionalEmail,
  address: optionalText(300),
  amount: money.default(0),
  paymentStatus: z.enum(PAYMENT_STATUSES).default("PENDING"),
  notes: optionalText(),
}).strict();

const taskCreate = z.object({
  title: requiredText(160),
  description: optionalText(4000),
  assignedTo: optionalId,
  dueDate: dateSchema.optional(),
  priority: z.enum(TASK_PRIORITIES).default("MEDIUM"),
  status: z.enum(TASK_STATUSES).default("TODO"),
  eventIds: optionalEventIds,
}).strict();

const shoppingBase = z.object({
  name: requiredText(160),
  shoppingType: z.enum(SHOPPING_TYPES).default("DAILY"),
  quantity: z.string().trim().min(1).max(80).default("1"),
  category: optionalText(60),
  estimatedPrice: money.default(0),
  actualPrice: money.optional(),
  assignedTo: optionalId,
  eventIds: optionalEventIds,
  status: z.enum(SHOPPING_STATUSES).default("PENDING"),
  notes: optionalText(),
}).strict();
const shoppingCreate = shoppingBase.refine((item) => item.shoppingType !== "EVENT" || item.eventIds?.length, {
  path: ["eventIds"],
  message: "An event is required for event shopping",
});
const shoppingUpdate = updateSchema(shoppingBase);

const reminderCreate = z.object({
  title: requiredText(160),
  description: optionalText(4000),
  date: dateSchema,
  time: timeSchema,
  eventIds: optionalEventIds,
  assignedTo: optionalId,
  status: z.enum(REMINDER_STATUSES).default("UPCOMING"),
}).strict();

const functionCreate = z.object({
  eventIds: optionalEventIds,
  name: requiredText(120),
  date: dateSchema,
  startTime: timeSchema.optional(),
  endTime: timeSchema.optional(),
  venue: optionalText(300),
  description: optionalText(3000),
}).strict();

const checklistCreate = z.object({
  eventIds: optionalEventIds,
  title: requiredText(160),
  description: optionalText(3000),
  dueDate: dateSchema.optional(),
  priority: z.enum(TASK_PRIORITIES).default("MEDIUM"),
  assignedTo: optionalId,
  isCompleted: z.boolean().default(false),
}).strict();

const scheduleCreate = z.object({
  eventIds: optionalEventIds,
  title: requiredText(160),
  time: timeSchema,
  description: optionalText(3000),
  responsiblePerson: optionalText(120),
}).strict();

export const resourceSchemas = {
  familyMembers: { create: familyMemberCreate, update: updateSchema(familyMemberCreate) },
  events: { create: eventCreate, update: eventUpdate },
  guests: { create: legacyEventAssociation(guestCreate), update: legacyEventAssociation(updateSchema(guestCreate)) },
  expenses: { create: legacyEventAssociation(expenseCreate), update: legacyEventAssociation(updateSchema(expenseCreate)) },
  vendors: { create: legacyEventAssociation(vendorCreate), update: legacyEventAssociation(updateSchema(vendorCreate)) },
  tasks: { create: legacyEventAssociation(taskCreate), update: legacyEventAssociation(updateSchema(taskCreate)) },
  shopping: { create: legacyEventAssociation(shoppingCreate), update: legacyEventAssociation(shoppingUpdate) },
  reminders: { create: legacyEventAssociation(reminderCreate), update: legacyEventAssociation(updateSchema(reminderCreate)) },
  functions: { create: functionCreate, update: updateSchema(functionCreate) },
  checklist: { create: checklistCreate, update: updateSchema(checklistCreate) },
  schedule: { create: scheduleCreate, update: updateSchema(scheduleCreate) },
};

export const resourceListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.string().min(1).max(40).optional(),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().max(100).optional(),
  inactive: z.enum(["true", "false"]).transform((value) => value === "true").default(false),
  familyId: objectIdSchema,
  eventId: objectIdSchema.optional(),
  relatedEvent: objectIdSchema.optional(),
  familyMemberId: z.union([objectIdSchema, z.literal("unassigned")]).optional(),
  status: z.string().max(40).optional(),
  shoppingType: z.enum(SHOPPING_TYPES).optional(),
  category: z.string().max(60).optional(),
  relationship: z.string().max(50).optional(),
  eventType: z.string().trim().min(1).max(60).optional(),
  rsvpStatus: z.enum(RSVP_STATUSES).optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  assignedTo: objectIdSchema.optional(),
  isCompleted: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  dateFrom: z.string().max(40).optional(),
  dateTo: z.string().max(40).optional(),
  period: z.enum(["UPCOMING", "PAST", "COMPLETED"]).optional(),
}).strict();
