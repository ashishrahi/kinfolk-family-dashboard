import { z } from "zod";
import { ATTENDANCE_STATUSES } from "@/config/constants";
import { dateSchema } from "@/modules/resources/resource.validation";
import { objectIdSchema } from "@/utils/pagination";

const text = (minimum = 0, maximum = 2000) => z.string().trim().min(minimum).max(maximum);
const optionalText = (maximum = 2000) => text(0, maximum).optional();
const money = z.number().finite().min(0).max(100000000).refine(
  (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-8,
  "Amount can have at most two decimal places",
);
const positive = z.number().finite().positive().max(100000000);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

function updateSchema(schema) {
  return schema.partial().strict().refine((value) => Object.keys(value).length > 0, "At least one field must be provided");
}

const projectFields = z.object({
  name: text(2, 160),
  category: text(2, 60),
  description: optionalText(4000),
  location: optionalText(300),
  startDate: dateSchema,
  expectedCompletionDate: dateSchema.optional(),
  actualCompletionDate: dateSchema.optional(),
  status: z.enum(["PLANNED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"]).default("PLANNED"),
  estimatedBudget: money.default(0),
  notes: optionalText(4000),
}).strict();
const project = projectFields.refine((value) => (
  !value.expectedCompletionDate || value.expectedCompletionDate >= value.startDate
), { path: ["expectedCompletionDate"], message: "Expected completion must be on or after start date" }).refine((value) => (
  !value.actualCompletionDate || value.actualCompletionDate >= value.startDate
), { path: ["actualCompletionDate"], message: "Actual completion must be on or after start date" });
const projectUpdate = updateSchema(projectFields).refine((value) => (
  !value.startDate || !value.expectedCompletionDate || value.expectedCompletionDate >= value.startDate
), { path: ["expectedCompletionDate"], message: "Expected completion must be on or after start date" }).refine((value) => (
  !value.startDate || !value.actualCompletionDate || value.actualCompletionDate >= value.startDate
), { path: ["actualCompletionDate"], message: "Actual completion must be on or after start date" });
const staff = z.object({
  name: text(2, 120),
  mobileNumber: text(5, 40),
  skill: text(2, 80),
  dailyFee: money.default(0),
  paymentType: z.enum(["DAILY", "MONTHLY", "FIXED_PROJECT"]).default("DAILY"),
  joiningDate: dateSchema.optional(),
  notes: optionalText(3000),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
}).strict();
const assignment = z.object({
  projectId: objectIdSchema,
  staffId: objectIdSchema,
  agreedDailyFee: money,
  assignmentDate: dateSchema,
  role: optionalText(100),
  status: z.enum(["ACTIVE", "COMPLETED", "INACTIVE"]).default("ACTIVE"),
}).strict();
const attendanceFields = z.object({
  projectId: objectIdSchema,
  staffId: objectIdSchema,
  date: dateSchema,
  status: z.enum(ATTENDANCE_STATUSES),
  arrivalTime: time.optional(),
  departureTime: time.optional(),
  notes: optionalText(),
}).strict();
const attendance = attendanceFields.refine((value) => (
  !value.arrivalTime || !value.departureTime || value.departureTime > value.arrivalTime
), { path: ["departureTime"], message: "Departure time must be after arrival time" });
const material = z.object({
  name: text(2, 120),
  category: text(2, 60),
  unit: text(1, 40),
  tracksStock: z.boolean().default(false),
  currentStock: z.number().finite().min(0).optional(),
  minimumStock: z.number().finite().min(0).optional(),
  notes: optionalText(),
}).strict();
const purchaseFields = z.object({
  projectId: objectIdSchema,
  materialId: objectIdSchema,
  quantityPurchased: positive,
  purchasePrice: money,
  paymentStatus: z.enum(["PENDING", "PARTIAL", "PAID"]).default("PENDING"),
  paidAmount: money.default(0),
  paymentMethod: optionalText(60),
  paidBy: optionalText(120),
  purchaseDate: dateSchema,
  vendor: optionalText(160),
  receiptReference: optionalText(160),
  quantityUsed: z.number().finite().min(0).default(0),
  notes: optionalText(),
}).strict();
const purchase = purchaseFields.refine((value) => value.quantityUsed <= value.quantityPurchased, {
  path: ["quantityUsed"],
  message: "Quantity used cannot exceed quantity purchased",
}).refine((value) => (value.paidAmount || 0) <= value.quantityPurchased * value.purchasePrice + 0.009, {
  path: ["paidAmount"],
  message: "Amount paid cannot exceed purchase total",
}).refine((value) => value.quantityPurchased * value.purchasePrice <= 100000000 + 0.009, {
  path: ["purchasePrice"],
  message: "Purchase total cannot exceed 100000000",
});
const purchaseUpdate = updateSchema(purchaseFields).refine((value) => (
  value.quantityPurchased === undefined || value.quantityUsed === undefined
    || value.quantityUsed <= value.quantityPurchased
), {
  path: ["quantityUsed"],
  message: "Quantity used cannot exceed quantity purchased",
});
const expenseFields = z.object({
  projectId: objectIdSchema,
  category: z.enum(["LABOUR", "MATERIALS", "TRANSPORTATION", "EQUIPMENT", "CONTRACTOR", "OTHER"]),
  description: text(2, 300),
  amount: positive,
  date: dateSchema,
  paymentStatus: z.enum(["PENDING", "PARTIAL", "PAID"]).default("PENDING"),
  paidAmount: money.default(0),
  paidBy: optionalText(120),
  paymentMethod: optionalText(60),
  receiptReference: optionalText(160),
  notes: optionalText(),
}).strict();
const expense = expenseFields.refine((value) => value.paidAmount <= value.amount, {
  path: ["paidAmount"],
  message: "Paid amount cannot exceed expense amount",
});
const payment = z.object({
  projectId: objectIdSchema,
  staffId: objectIdSchema,
  paymentDate: dateSchema,
  amount: positive,
  paymentMethod: optionalText(60),
  paymentPeriod: optionalText(100),
  reference: optionalText(160),
  notes: optionalText(),
  isAdvance: z.boolean().default(false),
}).strict();
const activity = z.object({
  projectId: objectIdSchema,
  description: text(2, 2000),
  progress: z.number().int().min(0).max(100).optional(),
  date: dateSchema,
}).strict();

export const householdSchemas = {
  projects: { create: project, update: projectUpdate },
  staff: { create: staff, update: updateSchema(staff) },
  assignments: { create: assignment, update: updateSchema(assignment) },
  attendance: { create: attendance, update: updateSchema(attendanceFields) },
  materials: { create: material, update: updateSchema(material) },
  purchases: { create: purchase, update: purchaseUpdate },
  expenses: { create: expense, update: updateSchema(expenseFields) },
  payments: { create: payment, update: updateSchema(payment) },
  activity: { create: activity, update: updateSchema(activity) },
};

export const householdListQuerySchema = z.object({
  familyId: objectIdSchema,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
  inactive: z.enum(["true", "false"]).transform((value) => value === "true").default(false),
  projectId: objectIdSchema.optional(),
  staffId: objectIdSchema.optional(),
  status: z.string().max(40).optional(),
  category: z.string().max(60).optional(),
  dateFrom: dateSchema.optional(),
  dateTo: dateSchema.optional(),
}).strict().refine((query) => !query.dateFrom || !query.dateTo || query.dateFrom <= query.dateTo, {
  path: ["dateTo"],
  message: "dateFrom must be before dateTo",
});

export function normalizeMobile(value) {
  return value.replace(/\D/g, "");
}
