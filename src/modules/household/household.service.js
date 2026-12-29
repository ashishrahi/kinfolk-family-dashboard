import mongoose from "mongoose";
import HouseholdProject from "@/models/HouseholdProject";
import HouseholdStaff from "@/models/HouseholdStaff";
import ProjectWorker from "@/models/ProjectWorker";
import ProjectAttendance from "@/models/ProjectAttendance";
import HouseholdMaterial from "@/models/HouseholdMaterial";
import ProjectMaterial from "@/models/ProjectMaterial";
import HouseholdExpense from "@/models/HouseholdExpense";
import StaffPayment from "@/models/StaffPayment";
import ProjectActivity from "@/models/ProjectActivity";
import { ApiError } from "@/errors/api-error";
import { requireRole } from "@/middleware/authorize";
import { requireFamilyMembership } from "@/middleware/family-access";
import { householdSchemas, normalizeMobile } from "@/modules/household/household.validation";
import { parseObjectId, paginationMeta } from "@/utils/pagination";
import { calculatePurchaseTotal, summarizePurchaseCosts } from "@/lib/material-pricing";

const resources = {
  projects: { model: HouseholdProject, search: ["name", "category", "location"], date: "startDate", populate: [] },
  staff: { model: HouseholdStaff, search: ["name", "mobileNumber", "skill"], date: "joiningDate", populate: [] },
  assignments: { model: ProjectWorker, search: ["role"], date: "assignmentDate", populate: [["projectId", "name"], ["staffId", "name mobileNumber skill status isActive"]] },
  attendance: { model: ProjectAttendance, search: ["notes"], date: "date", populate: [["projectId", "name"], ["staffId", "name mobileNumber"]] },
  materials: { model: HouseholdMaterial, search: ["name", "category"], date: "createdAt", populate: [] },
  purchases: { model: ProjectMaterial, search: ["vendor", "receiptReference"], date: "purchaseDate", populate: [["projectId", "name"], ["materialId", "name unit category"]] },
  expenses: { model: HouseholdExpense, search: ["description", "category", "paidBy"], date: "date", populate: [["projectId", "name"]] },
  payments: { model: StaffPayment, search: ["paymentPeriod", "reference"], date: "paymentDate", populate: [["projectId", "name"], ["staffId", "name mobileNumber"]] },
  activity: { model: ProjectActivity, search: ["description"], date: "date", populate: [["projectId", "name"]] },
};

const asObjectId = (id) => new mongoose.Types.ObjectId(id);
const activeFilter = (inactive) => ({ isActive: inactive ? false : { $ne: false } });
const calendarDate = (value) => {
  const date = new Date(value);
  date.setUTCHours(0, 0, 0, 0);
  return date;
};

export function attendancePayableDays(status) {
  if (status === "PRESENT") return 1;
  if (status === "HALF_DAY") return 0.5;
  return 0;
}
export function calculateAttendancePayable(attendance) {
  return Math.round(attendance.reduce(
    (total, item) => total + attendancePayableDays(item.status) * Number(item.dailyFeeSnapshot || 0),
    0,
  ) * 100) / 100;
}

export function expensePaymentStatus(amount, paidAmount) {
  if (paidAmount >= amount) return "PAID";
  return paidAmount > 0 ? "PARTIAL" : "PENDING";
}

export function calculateHouseholdTotals({
  labour = 0, materials = 0, materialsPaid = 0, expenses = 0, staffPaid = 0, expensePaid = 0,
}) {
  const total = labour + materials + expenses;
  const paid = staffPaid + materialsPaid + expensePaid;
  return {
    labour: Math.round(labour * 100) / 100,
    materials: Math.round(materials * 100) / 100,
    expenses: Math.round(expenses * 100) / 100,
    totalProjectExpenses: Math.round(total * 100) / 100,
    totalAmountPaid: Math.round(paid * 100) / 100,
    outstandingAmount: Math.max(0, Math.round((
      labour - staffPaid + materials - materialsPaid + expenses - expensePaid
    ) * 100) / 100),
  };
}

function ensureFound(document, name) {
  if (!document) throw new ApiError(404, `${name} not found`, "NOT_FOUND");
  return document;
}

async function assertFamilyRecord(model, id, familyId, label, { active = true } = {}) {
  const filter = { _id: parseObjectId(String(id)), familyId };
  if (active) filter.isActive = { $ne: false };
  const record = await model.findOne(filter).select("_id").lean();
  if (!record) throw new ApiError(400, `${label} must belong to this family and be active`, "INVALID_RELATIONSHIP");
  return record;
}

async function assertRelationships(name, familyId, values) {
  const projectId = values.projectId;
  const staffId = values.staffId;
  if (["assignments", "attendance", "purchases", "expenses", "payments", "activity"].includes(name) && projectId) {
    await assertFamilyRecord(HouseholdProject, projectId, familyId, "Project");
  }
  if (["assignments", "attendance", "payments"].includes(name) && staffId) {
    await assertFamilyRecord(HouseholdStaff, staffId, familyId, "Staff member");
    if (["assignments", "attendance"].includes(name)) {
      const activeStaff = await HouseholdStaff.exists({ _id: staffId, familyId, status: "ACTIVE", isActive: { $ne: false } });
      if (!activeStaff) throw new ApiError(400, "Only active staff can be assigned or marked present", "STAFF_INACTIVE");
    }
  }
  if (name === "purchases" && values.materialId) {
    await assertFamilyRecord(HouseholdMaterial, values.materialId, familyId, "Material");
  }
  if (name === "attendance" && projectId && staffId) {
    const assigned = await ProjectWorker.exists({
      familyId, projectId, staffId, status: "ACTIVE", isActive: { $ne: false },
    });
    if (!assigned) throw new ApiError(400, "Assign this staff member to the project before recording attendance", "WORKER_NOT_ASSIGNED");
  }
}

function scopedFilter(definition, familyId, query) {
  const filter = { familyId, ...activeFilter(query.inactive) };
  if (["staff", "assignments"].includes(query.resource)
    && !query.inactive && (!query.status || (query.resource === "assignments" && query.status === "ALL"))) {
    filter.status = "ACTIVE";
  }
  if (query.projectId && ["assignments", "attendance", "purchases", "expenses", "payments", "activity"].includes(query.resource)) filter.projectId = query.projectId;
  if (query.staffId && ["assignments", "attendance", "payments"].includes(query.resource)) filter.staffId = query.staffId;
  if (query.status && query.status !== "ALL"
    && ["projects", "staff", "assignments", "attendance", "expenses"].includes(query.resource)) {
    filter.status = query.status;
  }
  if (query.category && ["projects", "materials", "expenses"].includes(query.resource)) filter.category = query.category;
  if (query.dateFrom || query.dateTo) {
    filter[definition.date] = {};
    if (query.dateFrom) {
      filter[definition.date].$gte = new Date(query.dateFrom);
      filter[definition.date].$gte.setUTCHours(0, 0, 0, 0);
    }
    if (query.dateTo) {
      const end = new Date(query.dateTo);
      end.setUTCHours(23, 59, 59, 999);
      filter[definition.date].$lte = end;
    }
  }
  if (query.search && definition.search.length) {
    const regex = new RegExp(query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = definition.search.map((field) => ({ [field]: regex }));
  }
  return filter;
}

export async function list(name, userId, query) {
  const definition = resources[name];
  if (!definition) throw new ApiError(404, "Household resource not found", "RESOURCE_NOT_FOUND");
  const familyId = parseObjectId(query.familyId, "familyId");
  const { membership } = await requireFamilyMembership(userId, familyId);
  const filters = scopedFilter(definition, familyId, { ...query, resource: name });
  const offset = (query.page - 1) * query.limit;
  let find = definition.model.find(filters).sort({ [definition.date]: -1, _id: 1 }).skip(offset).limit(query.limit);
  for (const [path, select] of definition.populate) find = find.populate({ path, select, match: { familyId } });
  const [data, total] = await Promise.all([find.lean(), definition.model.countDocuments(filters)]);
  return { data, meta: paginationMeta({ page: query.page, limit: query.limit, total }) };
}

export async function get(name, userId, familyIdValue, idValue) {
  const definition = resources[name];
  if (!definition) throw new ApiError(404, "Household resource not found", "RESOURCE_NOT_FOUND");
  const familyId = parseObjectId(familyIdValue, "familyId");
  const id = parseObjectId(idValue);
  await requireFamilyMembership(userId, familyId);
  let find = definition.model.findOne({ _id: id, familyId, isActive: { $ne: false } });
  for (const [path, select] of definition.populate) find = find.populate({ path, select, match: { familyId } });
  return ensureFound(await find.lean(), name);
}

function prepareValues(name, values, familyId, userId) {
  if (name === "staff") {
    const normalizedMobile = normalizeMobile(values.mobileNumber);
    if (normalizedMobile.length < 5) throw new ApiError(400, "Enter a valid mobile number", "INVALID_MOBILE");
    return { ...values, normalizedMobile, familyId };
  }
  if (name === "attendance") {
    return { ...values, date: calendarDate(values.date), familyId };
  }
  if (name === "purchases") {
    return {
      ...values,
      familyId,
      totalAmount: calculatePurchaseTotal(values.quantityPurchased, values.purchasePrice),
    };
  }
  if (name === "expenses") {
    const paidAmount = values.paidAmount || 0;
    return {
      ...values,
      familyId,
      paidAmount,
      paymentStatus: expensePaymentStatus(values.amount, paidAmount),
    };
  }
  if (name === "projects" || name === "activity") return { ...values, familyId, createdBy: userId };
  return { ...values, familyId };
}

async function feeForAssignment(familyId, projectId, staffId) {
  const assignment = await ProjectWorker.findOne({
    familyId, projectId, staffId, status: "ACTIVE", isActive: { $ne: false },
  }).select("agreedDailyFee").lean();
  if (!assignment) throw new ApiError(400, "No active project assignment exists for this worker", "WORKER_NOT_ASSIGNED");
  return assignment.agreedDailyFee;
}

async function changeStock(materialId, familyId, delta, session) {
  if (!delta) return;
  if (delta > 0) {
    const result = await HouseholdMaterial.updateOne(
      { _id: materialId, familyId, tracksStock: true, isActive: { $ne: false } },
      { $inc: { currentStock: delta } },
      { session },
    );
    if (!result.matchedCount) throw new ApiError(409, "Stock tracking is not enabled for this material", "STOCK_NOT_TRACKED");
    return;
  }
  const result = await HouseholdMaterial.updateOne(
    { _id: materialId, familyId, tracksStock: true, isActive: { $ne: false }, currentStock: { $gte: -delta } },
    { $inc: { currentStock: delta } },
    { session },
  );
  if (!result.matchedCount) throw new ApiError(409, "This change would make material stock negative", "INSUFFICIENT_STOCK");
}

async function withTransaction(callback) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => { result = await callback(session); });
    return result;
  } finally {
    await session.endSession();
  }
}

async function lockPaymentAssignments(session, familyId, assignments) {
  const uniqueAssignments = new Map(
    assignments.map(({ projectId, staffId }) => [`${projectId}:${staffId}`, { projectId, staffId }]),
  );
  const ordered = [...uniqueAssignments.values()].sort((left, right) => (
    `${left.projectId}:${left.staffId}`.localeCompare(`${right.projectId}:${right.staffId}`)
  ));
  for (const assignment of ordered) {
    const result = await ProjectWorker.updateOne(
      {
        familyId, projectId: assignment.projectId, staffId: assignment.staffId,
        isActive: { $ne: false },
      },
      { $inc: { paymentRevision: 1 } },
      { session },
    );
    if (!result.matchedCount) throw new ApiError(400, "A project assignment is required for staff payments", "WORKER_NOT_ASSIGNED");
  }
}

async function createPurchase(values, familyId) {
  return withTransaction(async (session) => {
    const material = await HouseholdMaterial.findOne({
      _id: values.materialId, familyId, isActive: { $ne: false },
    }).session(session).lean();
    ensureFound(material, "Material");
    if (material.tracksStock) {
      await changeStock(material._id, familyId, values.quantityPurchased - values.quantityUsed, session);
    }
    const totalAmount = calculatePurchaseTotal(values.quantityPurchased, values.purchasePrice);
    if (totalAmount === null) throw new ApiError(400, "A valid quantity and unit price are required", "INVALID_PURCHASE_PRICE");
    if (totalAmount > 100000000) {
      throw new ApiError(400, "Purchase total cannot exceed 100000000", "INVALID_PURCHASE_TOTAL");
    }
    const paidAmount = values.paidAmount || 0;
    if (paidAmount > totalAmount) throw new ApiError(400, "Paid amount cannot exceed purchase total", "INVALID_PAID_AMOUNT");
    const [record] = await ProjectMaterial.create([{
      ...values,
      familyId,
      totalAmount,
      paidAmount,
      paymentStatus: expensePaymentStatus(totalAmount, paidAmount),
    }], { session });
    return record.toObject();
  });
}

async function updatePurchase(existing, values, familyId) {
  return withTransaction(async (session) => {
    const next = { ...existing, ...values };
    if (String(next.materialId) !== String(existing.materialId)) {
      throw new ApiError(400, "A purchase material cannot be changed; deactivate it and create a new purchase", "MATERIAL_IMMUTABLE");
    }
    if (next.quantityUsed > next.quantityPurchased) {
      throw new ApiError(400, "Quantity used cannot exceed quantity purchased", "INVALID_USAGE");
    }
    const calculatedTotal = calculatePurchaseTotal(next.quantityPurchased, next.purchasePrice);
    if (calculatedTotal === null && Number(next.quantityPurchased) !== Number(existing.quantityPurchased)) {
      throw new ApiError(400, "A unit price is required to change purchased quantity", "INVALID_PURCHASE_PRICE");
    }
    const totalAmount = calculatedTotal ?? (
      Number.isFinite(existing.totalAmount) && existing.totalAmount >= 0 ? existing.totalAmount : null
    );
    if (totalAmount !== null && totalAmount > 100000000) {
      throw new ApiError(400, "Purchase total cannot exceed 100000000", "INVALID_PURCHASE_TOTAL");
    }
    const paidAmount = next.paidAmount || 0;
    if (totalAmount !== null && paidAmount > totalAmount) {
      throw new ApiError(400, "Paid amount cannot exceed purchase total", "INVALID_PAID_AMOUNT");
    }
    const material = await HouseholdMaterial.findOne({
      _id: existing.materialId, familyId, isActive: { $ne: false },
    }).session(session).lean();
    ensureFound(material, "Material");
    if (material.tracksStock) {
      const delta = (next.quantityPurchased - next.quantityUsed)
        - (existing.quantityPurchased - existing.quantityUsed);
      await changeStock(material._id, familyId, delta, session);
    }
    return ProjectMaterial.findOneAndUpdate(
      { _id: existing._id, familyId, isActive: { $ne: false } },
      { $set: {
        ...values,
        ...(totalAmount !== null ? { totalAmount } : {}),
        paidAmount,
        ...(totalAmount !== null ? { paymentStatus: expensePaymentStatus(totalAmount, paidAmount) } : {}),
      } },
      { new: true, runValidators: true, session, strict: "throw" },
    ).lean();
  });
}

export async function create(name, userId, familyIdValue, values) {
  const definition = resources[name];
  if (!definition) throw new ApiError(404, "Household resource not found", "RESOURCE_NOT_FOUND");
  const familyId = parseObjectId(familyIdValue, "familyId");
  await requireFamilyMembership(userId, familyId);
  await assertRelationships(name, familyId, values);
  const prepared = prepareValues(name, values, familyId, userId);

  if (name === "staff") {
    const duplicate = await HouseholdStaff.exists({
      familyId, normalizedMobile: prepared.normalizedMobile,
    });
    if (duplicate) throw new ApiError(409, "A staff member with this mobile number already exists", "DUPLICATE_STAFF");
  }
  if (name === "assignments") {
    const duplicate = await ProjectWorker.exists({
      familyId, projectId: values.projectId, staffId: values.staffId, isActive: { $ne: false },
    });
    if (duplicate) throw new ApiError(409, "This worker is already assigned to the project", "DUPLICATE_ASSIGNMENT");
  }
  if (name === "attendance") {
    prepared.date = calendarDate(prepared.date);
    const duplicate = await ProjectAttendance.exists({
      familyId, projectId: values.projectId, staffId: values.staffId, date: values.date, isActive: { $ne: false },
    });
    if (duplicate) throw new ApiError(409, "Attendance is already recorded for this worker and date", "DUPLICATE_ATTENDANCE");
    prepared.dailyFeeSnapshot = await feeForAssignment(familyId, values.projectId, values.staffId);
  }
  if (name === "payments") {
    return withTransaction(async (session) => {
      await lockPaymentAssignments(session, familyId, [values]);
      await validatePayment(values, familyId, undefined, session);
      const [record] = await definition.model.create([prepared], { session });
      return record.toObject();
    });
  }
  if (name === "purchases") return createPurchase(values, familyId);
  const [record] = await definition.model.create([prepared]);
  return record.toObject();
}

export async function createAttendanceBatch(userId, familyIdValue, entries) {
  const familyId = parseObjectId(familyIdValue, "familyId");
  await requireFamilyMembership(userId, familyId);
  const keys = entries.map((entry) => `${entry.projectId}:${entry.staffId}:${entry.date.toISOString().slice(0, 10)}`);
  if (new Set(keys).size !== keys.length) {
    throw new ApiError(409, "A worker can only have one attendance record per project and date", "DUPLICATE_ATTENDANCE");
  }
  const session = await mongoose.startSession();
  try {
    let records = [];
    await session.withTransaction(async () => {
      const prepared = [];
      for (const entry of entries) {
        entry.date = calendarDate(entry.date);
        await assertRelationships("attendance", familyId, entry);
        const duplicate = await ProjectAttendance.exists({
          familyId, projectId: entry.projectId, staffId: entry.staffId,
          date: entry.date, isActive: { $ne: false },
        }).session(session);
        if (duplicate) throw new ApiError(409, "Attendance is already recorded for a worker and date", "DUPLICATE_ATTENDANCE");
        const dailyFeeSnapshot = await feeForAssignment(familyId, entry.projectId, entry.staffId);
        prepared.push({ ...entry, familyId, dailyFeeSnapshot });
      }
      records = await ProjectAttendance.create(prepared, { session });
    });
    return records.map((record) => record.toObject());
  } finally {
    await session.endSession();
  }
}

async function validatePayment(values, familyId, excludeId, session) {
  const attendanceFilter = {
    familyId, projectId: values.projectId, staffId: values.staffId, isActive: { $ne: false },
  };
  let attendanceQuery = ProjectAttendance.find(attendanceFilter);
  if (session) attendanceQuery = attendanceQuery.session(session);
  const attendance = await attendanceQuery.select("status dailyFeeSnapshot").lean();
  const payable = calculateAttendancePayable(attendance);
  const paymentFilter = { ...attendanceFilter };
  delete paymentFilter.isActive;
  paymentFilter.isActive = { $ne: false };
  paymentFilter.isAdvance = { $ne: true };
  if (excludeId) paymentFilter._id = { $ne: excludeId };
  let paidQuery = StaffPayment.aggregate([
    { $match: paymentFilter },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);
  if (session) paidQuery = paidQuery.session(session);
  const paid = await paidQuery;
  if (!values.isAdvance && Number(paid[0]?.total || 0) + values.amount > payable + 0.009) {
    throw new ApiError(409, "Payment exceeds this worker's unpaid attendance wages. Mark it as an advance to continue.", "PAYMENT_EXCEEDS_PAYABLE");
  }
}

export async function update(name, userId, familyIdValue, idValue, values) {
  const definition = resources[name];
  if (!definition) throw new ApiError(404, "Household resource not found", "RESOURCE_NOT_FOUND");
  const familyId = parseObjectId(familyIdValue, "familyId");
  const id = parseObjectId(idValue);
  const { membership } = await requireFamilyMembership(userId, familyId);
  const existing = ensureFound(await definition.model.findOne({
    _id: id, familyId, isActive: { $ne: false },
  }).lean(), name);
  const next = { ...existing, ...values };
  await assertRelationships(name, familyId, next);
  if (name === "projects") {
    if (next.expectedCompletionDate && next.expectedCompletionDate < next.startDate) {
      throw new ApiError(400, "Expected completion must be on or after start date", "INVALID_DATE_RANGE");
    }
    if (next.actualCompletionDate && next.actualCompletionDate < next.startDate) {
      throw new ApiError(400, "Actual completion must be on or after start date", "INVALID_DATE_RANGE");
    }
  }
  if (name === "staff" && values.mobileNumber) {
    const normalizedMobile = normalizeMobile(values.mobileNumber);
    const duplicate = await HouseholdStaff.exists({
      _id: { $ne: id }, familyId, normalizedMobile,
    });
    if (duplicate) throw new ApiError(409, "A staff member with this mobile number already exists", "DUPLICATE_STAFF");
    values = { ...values, normalizedMobile };
  }
  if (name === "attendance") {
    requireRole(membership, ["OWNER"]);
    if (String(next.projectId) !== String(existing.projectId) || String(next.staffId) !== String(existing.staffId)) {
      throw new ApiError(400, "An attendance record cannot be reassigned to another project or worker", "ATTENDANCE_ASSIGNMENT_IMMUTABLE");
    }
    next.date = calendarDate(next.date);
    const duplicate = await ProjectAttendance.exists({
      _id: { $ne: id }, familyId, projectId: next.projectId, staffId: next.staffId, date: next.date, isActive: { $ne: false },
    });
    if (duplicate) throw new ApiError(409, "Attendance is already recorded for this worker and date", "DUPLICATE_ATTENDANCE");
    values = { ...values, correctedBy: userId };
    if (values.date) values.date = next.date;
  }
  if (name === "expenses") {
    const paidAmount = values.paidAmount ?? existing.paidAmount ?? 0;
    const amount = values.amount ?? existing.amount;
    if (paidAmount > amount) throw new ApiError(400, "Paid amount cannot exceed expense amount", "INVALID_PAID_AMOUNT");
    values = {
      ...values,
      paymentStatus: expensePaymentStatus(amount, paidAmount),
    };
  }
  if (name === "payments") {
    return withTransaction(async (session) => {
      await lockPaymentAssignments(session, familyId, [existing, next]);
      await validatePayment(next, familyId, id, session);
      return definition.model.findOneAndUpdate(
        { _id: id, familyId, isActive: { $ne: false } },
        { $set: values },
        { new: true, runValidators: true, strict: "throw", session },
      ).lean();
    });
  }
  if (name === "attendance") {
    return withTransaction(async (session) => {
      await lockPaymentAssignments(session, familyId, [existing]);
      let attendanceQuery = ProjectAttendance.find({
        familyId, projectId: next.projectId, staffId: next.staffId, isActive: { $ne: false },
        _id: { $ne: id },
      });
      attendanceQuery = attendanceQuery.session(session);
      const attendanceRows = await attendanceQuery.select("status dailyFeeSnapshot").lean();
      const revisedPayable = calculateAttendancePayable([...attendanceRows, {
        status: next.status,
        dailyFeeSnapshot: existing.dailyFeeSnapshot,
      }]);
      let paymentsQuery = StaffPayment.aggregate([
        { $match: { familyId, projectId: next.projectId, staffId: next.staffId, isActive: { $ne: false }, isAdvance: { $ne: true } } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]);
      paymentsQuery = paymentsQuery.session(session);
      const paid = await paymentsQuery;
      if (Number(paid[0]?.total || 0) > revisedPayable + 0.009) {
        throw new ApiError(409, "This correction would make wages lower than payments already made", "ATTENDANCE_BELOW_PAID_WAGES");
      }
      return definition.model.findOneAndUpdate(
        { _id: id, familyId, isActive: { $ne: false } },
        { $set: values },
        { new: true, runValidators: true, strict: "throw", session },
      ).lean();
    });
  }
  if (name === "purchases") return updatePurchase(existing, values, familyId);
  if (name === "materials" && values.tracksStock !== undefined && values.tracksStock !== existing.tracksStock) {
    const purchases = await ProjectMaterial.exists({ familyId, materialId: id, isActive: { $ne: false } });
    if (purchases) throw new ApiError(409, "Stock tracking cannot be changed after purchases are recorded", "STOCK_MODE_IN_USE");
  }
  const updated = await definition.model.findOneAndUpdate(
    { _id: id, familyId, isActive: { $ne: false } },
    { $set: values },
    { new: true, runValidators: true, strict: "throw" },
  ).lean();
  return ensureFound(updated, name);
}

export async function remove(name, userId, familyIdValue, idValue) {
  const definition = resources[name];
  if (!definition) throw new ApiError(404, "Household resource not found", "RESOURCE_NOT_FOUND");
  const familyId = parseObjectId(familyIdValue, "familyId");
  const id = parseObjectId(idValue);
  const { membership } = await requireFamilyMembership(userId, familyId);
  if (name === "attendance") requireRole(membership, ["OWNER"]);
  const existing = ensureFound(await definition.model.findOne({
    _id: id, familyId, isActive: { $ne: false },
  }).lean(), name);
  if (name === "materials") {
    const referenced = await ProjectMaterial.exists({ familyId, materialId: id, isActive: { $ne: false } });
    if (referenced) throw new ApiError(409, "Materials with project purchase records cannot be deactivated", "MATERIAL_IN_USE");
  }
  if (name === "payments") {
    await withTransaction(async (session) => {
      if (!existing.isAdvance) await lockPaymentAssignments(session, familyId, [existing]);
      await definition.model.updateOne(
        { _id: id, familyId, isActive: { $ne: false } },
        { $set: { isActive: false, deactivatedAt: new Date(), deactivatedBy: userId } },
        { session },
      );
    });
    return null;
  }
  if (name === "purchases") {
    await withTransaction(async (session) => {
      const material = await HouseholdMaterial.findOne({
        _id: existing.materialId, familyId, tracksStock: true, isActive: { $ne: false },
      }).session(session).lean();
      if (material) await changeStock(material._id, familyId, -(existing.quantityPurchased - existing.quantityUsed), session);
      await definition.model.updateOne(
        { _id: id, familyId, isActive: { $ne: false } },
        { $set: { isActive: false, deactivatedAt: new Date(), deactivatedBy: userId } },
        { session },
      );
    });
    return null;
  }
  if (name === "payments") {
    return withTransaction(async (session) => {
      const existing = ensureFound(await definition.model.findOne({
        _id: id, familyId, isActive: false,
      }).session(session).lean(), name);
      if (!existing.isAdvance) {
        await lockPaymentAssignments(session, familyId, [existing]);
        await validatePayment(existing, familyId, undefined, session);
      }
      const restored = await definition.model.findOneAndUpdate(
        { _id: id, familyId, isActive: false },
        { $set: { isActive: true, deactivatedAt: null, deactivatedBy: null } },
        { new: true, runValidators: true, session },
      ).lean();
      return ensureFound(restored, name);
    });
  }
  await definition.model.updateOne(
    { _id: id, familyId, isActive: { $ne: false } },
    { $set: { isActive: false, deactivatedAt: new Date(), deactivatedBy: userId } },
  );
  return null;
}

export async function restore(name, userId, familyIdValue, idValue) {
  const definition = resources[name];
  if (!definition) throw new ApiError(404, "Household resource not found", "RESOURCE_NOT_FOUND");
  const familyId = parseObjectId(familyIdValue, "familyId");
  const id = parseObjectId(idValue);
  const { membership } = await requireFamilyMembership(userId, familyId);
  if (name === "attendance") requireRole(membership, ["OWNER"]);
  if (name === "purchases") {
    return withTransaction(async (session) => {
      const existing = ensureFound(await definition.model.findOne({
        _id: id, familyId, isActive: false,
      }).session(session).lean(), name);
      const material = await HouseholdMaterial.findOne({
        _id: existing.materialId, familyId, isActive: { $ne: false },
      }).session(session).lean();
      ensureFound(material, "Material");
      if (material.tracksStock) {
        await changeStock(material._id, familyId, existing.quantityPurchased - existing.quantityUsed, session);
      }
      const restored = await definition.model.findOneAndUpdate(
        { _id: id, familyId, isActive: false },
        { $set: { isActive: true, deactivatedAt: null, deactivatedBy: null } },
        { new: true, runValidators: true, session },
      ).lean();
      return ensureFound(restored, name);
    });
  }
  const restored = await definition.model.findOneAndUpdate(
    { _id: id, familyId, isActive: false },
    { $set: { isActive: true, deactivatedAt: null, deactivatedBy: null } },
    { new: true, runValidators: true },
  ).lean();
  return ensureFound(restored, name);
}

function dateScope(field, from, to) {
  const date = {};
  if (from) {
    date.$gte = new Date(from);
    date.$gte.setUTCHours(0, 0, 0, 0);
  }
  if (to) {
    date.$lte = new Date(to);
    date.$lte.setUTCHours(23, 59, 59, 999);
  }
  return Object.keys(date).length ? { [field]: date } : {};
}

export async function getDashboard(userId, familyIdValue, { from, to, projectId } = {}) {
  const familyId = parseObjectId(familyIdValue, "familyId");
  await requireFamilyMembership(userId, familyId);
  const familyObjectId = asObjectId(familyId);
  const projectFilter = { familyId: familyObjectId, isActive: { $ne: false }, ...(projectId ? { _id: asObjectId(projectId) } : {}) };
  const projectIds = (await HouseholdProject.find(projectFilter).distinct("_id"));
  const common = { familyId: familyObjectId, isActive: { $ne: false }, projectId: { $in: projectIds } };
  const attendanceMatch = { ...common, ...dateScope("date", from, to) };
  const purchaseMatch = { ...common, ...dateScope("purchaseDate", from, to) };
  const expenseMatch = { ...common, ...dateScope("date", from, to) };
  const paymentMatch = { ...common, ...dateScope("paymentDate", from, to) };
  const localToday = new Date();
  const todayKey = `${localToday.getFullYear()}-${String(localToday.getMonth() + 1).padStart(2, "0")}-${String(localToday.getDate()).padStart(2, "0")}`;
  const todayStart = new Date(`${todayKey}T00:00:00.000Z`);
  const todayEnd = new Date(todayStart);
  todayEnd.setDate(todayEnd.getDate() + 1);
  const [
    projectStatuses, totalWorkers, attendanceRows, todayAttendance, purchaseTotals,
    paidExpenseTotals, attendanceByWorker, paymentTotals,
  ] = await Promise.all([
    HouseholdProject.aggregate([{ $match: projectFilter }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    ProjectWorker.distinct("staffId", { ...common, status: "ACTIVE" }),
    ProjectAttendance.find(attendanceMatch).select("status dailyFeeSnapshot staffId projectId").lean(),
    ProjectAttendance.countDocuments({
      ...common, date: { $gte: todayStart, $lt: todayEnd },
    }),
    ProjectMaterial.aggregate([
      { $match: purchaseMatch },
      {
        $project: {
          total: {
            $ifNull: [{
              $cond: [
                { $and: [{ $isNumber: "$quantityPurchased" }, { $gt: ["$quantityPurchased", 0] }, { $isNumber: "$purchasePrice" }, { $gte: ["$purchasePrice", 0] }] },
                { $round: [{ $multiply: ["$quantityPurchased", "$purchasePrice"] }, 2] },
                null,
              ],
            }, "$totalAmount"],
          },
          paidAmount: { $ifNull: ["$paidAmount", 0] },
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: "$total" },
          paid: { $sum: "$paidAmount" },
          count: { $sum: 1 },
          unpriced: { $sum: { $cond: [{ $eq: ["$total", null] }, 1, 0] } },
        },
      },
    ]),
    HouseholdExpense.aggregate([
      { $match: { ...expenseMatch, category: { $nin: ["MATERIALS"] } } },
      { $group: { _id: null, total: { $sum: "$amount" }, paid: { $sum: "$paidAmount" } } },
    ]),
    ProjectAttendance.aggregate([
      { $match: attendanceMatch },
      { $group: { _id: "$staffId", amount: { $sum: { $multiply: [
        { $switch: { branches: [
          { case: { $eq: ["$status", "PRESENT"] }, then: 1 },
          { case: { $eq: ["$status", "HALF_DAY"] }, then: 0.5 },
        ], default: 0 } },
        "$dailyFeeSnapshot",
      ] } } } },
    ]),
    StaffPayment.aggregate([
      { $match: paymentMatch }, { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
  ]);
  const statusCount = (status) => projectStatuses.find((row) => row._id === status)?.count || 0;
  const wageTotal = calculateAttendancePayable(attendanceRows);
  const purchaseTotal = purchaseTotals[0]?.total || 0;
  const unpricedMaterialPurchases = purchaseTotals[0]?.unpriced || 0;
  const materialPaid = purchaseTotals[0]?.paid || 0;
  const expensesTotal = paidExpenseTotals[0]?.total || 0;
  const staffPaid = paymentTotals[0]?.total || 0;
  const expensePaid = paidExpenseTotals[0]?.paid || 0;
  const totals = calculateHouseholdTotals({
    labour: wageTotal, materials: purchaseTotal, materialsPaid: materialPaid,
    expenses: expensesTotal, staffPaid, expensePaid,
  });
  const projectIdsForWorkers = projectIds.map(String);
  const workerIds = new Set(attendanceByWorker.map((row) => String(row._id)));
  return {
    totalProjects: projectStatuses.reduce((sum, row) => sum + row.count, 0),
    activeProjects: statusCount("PLANNED") + statusCount("IN_PROGRESS") + statusCount("ON_HOLD"),
    completedProjects: statusCount("COMPLETED"),
    totalWorkers: totalWorkers.length,
    todaysAttendance: todayAttendance,
    materialExpenses: !purchaseTotals[0]?.count || unpricedMaterialPurchases === purchaseTotals[0].count
      ? null : totals.materials,
    materialPurchases: purchaseTotals[0]?.count || 0,
    unpricedMaterialPurchases,
    labourCost: totals.labour,
    totalProjectExpenses: totals.totalProjectExpenses,
    totalAmountPaid: totals.totalAmountPaid,
    outstandingAmount: totals.outstandingAmount,
    workerCountWithAttendance: workerIds.size,
    projectCount: projectIdsForWorkers.length,
  };
}

export async function getProjectSummary(userId, familyIdValue, projectIdValue, { from, to } = {}) {
  const familyId = parseObjectId(familyIdValue, "familyId");
  const projectId = parseObjectId(projectIdValue, "projectId");
  await requireFamilyMembership(userId, familyId);
  const project = ensureFound(await HouseholdProject.findOne({
    _id: projectId, familyId, isActive: { $ne: false },
  }).lean(), "Project");
  const query = { familyId, projectId, isActive: { $ne: false } };
  const [workers, attendance, purchases, expenses, payments, activity] = await Promise.all([
    ProjectWorker.find(query).populate({ path: "staffId", select: "name skill mobileNumber", match: { familyId } }).lean(),
    ProjectAttendance.find({ ...query, ...dateScope("date", from, to) }).populate({ path: "staffId", select: "name", match: { familyId } }).sort({ date: -1 }).lean(),
    ProjectMaterial.find({ ...query, ...dateScope("purchaseDate", from, to) })
      .populate({ path: "materialId", select: "name unit", match: { familyId } })
      .populate({ path: "projectId", select: "name", match: { familyId } })
      .sort({ purchaseDate: -1 }).lean(),
    HouseholdExpense.find({ ...query, ...dateScope("date", from, to) }).sort({ date: -1 }).lean(),
    StaffPayment.find({ ...query, ...dateScope("paymentDate", from, to) }).populate({ path: "staffId", select: "name", match: { familyId } }).sort({ paymentDate: -1 }).lean(),
    ProjectActivity.find(query).sort({ date: -1 }).limit(50).lean(),
  ]);
  const workerSummaries = workers.map((worker) => {
    const records = attendance.filter((record) => String(record.staffId?._id || record.staffId) === String(worker.staffId?._id || worker.staffId));
    const payable = calculateAttendancePayable(records);
    const paid = payments.filter((payment) => (
      !payment.isAdvance && String(payment.staffId?._id || payment.staffId) === String(worker.staffId?._id || worker.staffId)
    )).reduce((sum, payment) => sum + payment.amount, 0);
    return { ...worker, attendanceCount: records.length, payable, paid, outstanding: Math.max(0, payable - paid) };
  });
  const wageTotal = workerSummaries.reduce((sum, worker) => sum + worker.payable, 0);
  const purchaseCosts = summarizePurchaseCosts(purchases);
  const purchaseTotal = purchaseCosts.total;
  const materialPaid = purchases.reduce((sum, item) => sum + (item.paidAmount || 0), 0);
  const expenseTotal = expenses.filter((item) => item.category !== "MATERIALS").reduce((sum, item) => sum + item.amount, 0);
  const staffPaid = payments.reduce((sum, payment) => sum + payment.amount, 0);
  const expensePaid = expenses.filter((item) => item.category !== "MATERIALS").reduce((sum, item) => sum + item.paidAmount, 0);
  const totals = calculateHouseholdTotals({
    labour: wageTotal, materials: purchaseTotal, materialsPaid: materialPaid,
    expenses: expenseTotal, staffPaid, expensePaid,
  });
  const latestProgress = activity.find((item) => item.progress !== undefined)?.progress || 0;
  return {
    project,
    workers: workerSummaries,
    attendance,
    purchases,
    expenses,
    payments,
    activity,
    totals: {
      budget: project.estimatedBudget,
      labour: totals.labour,
      materials: !purchases.length || !purchaseCosts.pricedPurchases ? null : totals.materials,
      expenses: totals.expenses,
      total: totals.totalProjectExpenses,
      paid: totals.totalAmountPaid,
      outstanding: totals.outstandingAmount,
      progress: latestProgress,
      unpricedMaterialPurchases: purchaseCosts.unpricedPurchases,
    },
  };
}

export async function restoreService(name, userId, familyId, id) {
  return restore(name, userId, familyId, id);
}

export function getHouseholdSchema(name, mode) {
  const schemas = householdSchemas[name];
  if (!schemas?.[mode]) throw new ApiError(404, "Household resource not found", "RESOURCE_NOT_FOUND");
  return schemas[mode];
}
