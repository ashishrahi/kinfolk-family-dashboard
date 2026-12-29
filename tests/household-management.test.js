import { afterEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import HouseholdProject from "@/models/HouseholdProject";
import HouseholdStaff from "@/models/HouseholdStaff";
import ProjectWorker from "@/models/ProjectWorker";
import ProjectAttendance from "@/models/ProjectAttendance";
import HouseholdMaterial from "@/models/HouseholdMaterial";
import ProjectMaterial from "@/models/ProjectMaterial";
import StaffPayment from "@/models/StaffPayment";
import * as familyAccess from "@/middleware/family-access";
import {
  attendancePayableDays, calculateAttendancePayable, calculateHouseholdTotals,
  create, createAttendanceBatch, expensePaymentStatus, getDashboard, update,
} from "@/modules/household/household.service";
import { householdListQuerySchema, householdSchemas, normalizeMobile } from "@/modules/household/household.validation";

const familyId = "64a000000000000000000001";
const projectId = "64a000000000000000000002";
const staffId = "64a000000000000000000003";

afterEach(() => {
  vi.restoreAllMocks();
});

function queryResult(value) {
  return { select: () => ({ lean: () => Promise.resolve(value) }) };
}

describe("household project and staff records", () => {
  it("validates project fields, completion dates, and rejects caller-supplied family scope", () => {
    const values = {
      name: "Kitchen painting",
      category: "Painting",
      startDate: "2026-03-10",
      expectedCompletionDate: "2026-03-15",
      estimatedBudget: 5000,
    };
    expect(householdSchemas.projects.create.safeParse(values).success).toBe(true);
    expect(householdSchemas.projects.create.safeParse({ ...values, expectedCompletionDate: "2026-03-01" }).success).toBe(false);
    expect(householdSchemas.projects.create.safeParse({ ...values, familyId }).success).toBe(false);
  });

  it("creates, updates, and soft-deactivates a project within the authenticated family", async () => {
    vi.spyOn(familyAccess, "requireFamilyMembership").mockResolvedValue({ membership: { role: "OWNER" } });
    const created = { _id: projectId, name: "Painting", familyId };
    const createSpy = vi.spyOn(HouseholdProject, "create").mockResolvedValue([{ toObject: () => created }]);
    expect(await create("projects", staffId, familyId, {
      name: "Painting", category: "Painting", startDate: new Date("2026-03-01"), status: "PLANNED", estimatedBudget: 1000,
    })).toEqual(created);
    expect(createSpy.mock.calls[0][0][0]).toMatchObject({ familyId, createdBy: staffId });

    vi.spyOn(HouseholdProject, "findOne").mockReturnValue({ lean: () => Promise.resolve(created) });
    vi.spyOn(HouseholdProject, "findOneAndUpdate").mockReturnValue({ lean: () => Promise.resolve({ ...created, name: "Updated" }) });
    expect(await update("projects", staffId, familyId, projectId, { name: "Updated" })).toMatchObject({ name: "Updated" });
    const updateSpy = vi.spyOn(HouseholdProject, "updateOne").mockResolvedValue({ matchedCount: 1 });
    const { remove } = await import("@/modules/household/household.service");
    await remove("projects", staffId, familyId, projectId);
    expect(updateSpy.mock.calls[0][0]).toMatchObject({ _id: expect.anything(), familyId, isActive: { $ne: false } });
  });

  it("normalizes staff phone numbers and blocks duplicate active staff", async () => {
    expect(normalizeMobile("+1 (415) 555-0199")).toBe("14155550199");
    vi.spyOn(familyAccess, "requireFamilyMembership").mockResolvedValue({ membership: { role: "OWNER" } });
    vi.spyOn(HouseholdStaff, "exists").mockResolvedValue(true);
    await expect(create("staff", staffId, familyId, {
      name: "Asha", mobileNumber: "+1 415 555 0199", skill: "Painting",
    })).rejects.toMatchObject({ code: "DUPLICATE_STAFF" });
  });

  it("requires a project-specific agreed fee when assigning a worker", () => {
    expect(householdSchemas.assignments.create.safeParse({
      projectId, staffId, agreedDailyFee: 850, assignmentDate: "2026-03-01", role: "Painter",
    }).success).toBe(true);
    expect(householdSchemas.assignments.create.safeParse({
      projectId, staffId, assignmentDate: "2026-03-01",
    }).success).toBe(false);
  });

  it("persists an agreed project fee without rewriting the staff directory fee", async () => {
    vi.spyOn(familyAccess, "requireFamilyMembership").mockResolvedValue({ membership: { role: "OWNER" } });
    vi.spyOn(HouseholdProject, "findOne").mockReturnValue(queryResult({ _id: projectId }));
    vi.spyOn(HouseholdStaff, "findOne").mockReturnValue(queryResult({ _id: staffId, dailyFee: 500 }));
    vi.spyOn(HouseholdStaff, "exists").mockResolvedValue(true);
    vi.spyOn(ProjectWorker, "exists").mockResolvedValue(false);
    const createAssignment = vi.spyOn(ProjectWorker, "create").mockImplementation(async (values) => [{ toObject: () => values[0] }]);
    const result = await create("assignments", staffId, familyId, {
      projectId, staffId, agreedDailyFee: 750, assignmentDate: new Date("2026-03-01"), status: "ACTIVE",
    });
    expect(result.agreedDailyFee).toBe(750);
    expect(createAssignment.mock.calls[0][0][0]).not.toHaveProperty("dailyFee");
  });

  it("restores soft-deactivated projects through the scoped repository", async () => {
    vi.spyOn(familyAccess, "requireFamilyMembership").mockResolvedValue({ membership: { role: "OWNER" } });
    const restored = { _id: projectId, familyId, isActive: true };
    const restoreSpy = vi.spyOn(HouseholdProject, "findOneAndUpdate").mockReturnValue({ lean: () => Promise.resolve(restored) });
    const { restore } = await import("@/modules/household/household.service");
    expect(await restore("projects", staffId, familyId, projectId)).toEqual(restored);
    expect(restoreSpy.mock.calls[0][0]).toMatchObject({ _id: expect.anything(), familyId, isActive: false });
  });
});

describe("attendance and wage accounting", () => {
  it("calculates present, half-day, absent, and leave payables", () => {
    expect(attendancePayableDays("PRESENT")).toBe(1);
    expect(attendancePayableDays("HALF_DAY")).toBe(0.5);
    expect(attendancePayableDays("ABSENT")).toBe(0);
    expect(attendancePayableDays("LEAVE")).toBe(0);
    expect(calculateAttendancePayable([
      { status: "PRESENT", dailyFeeSnapshot: 900 },
      { status: "HALF_DAY", dailyFeeSnapshot: 900 },
      { status: "ABSENT", dailyFeeSnapshot: 900 },
    ])).toBe(1350);
  });

  it("validates attendance times and deduplicates a same-day bulk request", async () => {
    expect(householdSchemas.attendance.create.safeParse({
      projectId, staffId, date: "2026-03-01", status: "PRESENT", arrivalTime: "10:00", departureTime: "09:00",
    }).success).toBe(false);
    vi.spyOn(familyAccess, "requireFamilyMembership").mockResolvedValue({ membership: { role: "OWNER" } });
    const entry = { projectId, staffId, date: new Date("2026-03-01"), status: "PRESENT" };
    await expect(createAttendanceBatch(staffId, familyId, [entry, { ...entry }]))
      .rejects.toMatchObject({ code: "DUPLICATE_ATTENDANCE" });
  });

  it("snapshots the agreed project fee when an attendance entry is created", async () => {
    vi.spyOn(familyAccess, "requireFamilyMembership").mockResolvedValue({ membership: { role: "MEMBER" } });
    vi.spyOn(HouseholdProject, "findOne").mockReturnValue(queryResult({ _id: projectId }));
    vi.spyOn(HouseholdStaff, "findOne").mockReturnValue(queryResult({ _id: staffId }));
    vi.spyOn(HouseholdStaff, "exists").mockResolvedValue(true);
    vi.spyOn(ProjectWorker, "exists").mockResolvedValue(true);
    vi.spyOn(ProjectAttendance, "exists").mockResolvedValue(false);
    vi.spyOn(ProjectWorker, "findOne").mockReturnValue(queryResult({ agreedDailyFee: 775 }));
    vi.spyOn(ProjectAttendance, "create").mockImplementation(async (values) => [{ toObject: () => values[0] }]);

    const saved = await create("attendance", staffId, familyId, {
      projectId, staffId, date: new Date("2026-03-01T12:00:00.000Z"), status: "PRESENT",
    });
    expect(saved.dailyFeeSnapshot).toBe(775);
    expect(saved.date.toISOString()).toBe("2026-03-01T00:00:00.000Z");
  });

  it("rejects an attendance entry already present in the database", async () => {
    vi.spyOn(familyAccess, "requireFamilyMembership").mockResolvedValue({ membership: { role: "MEMBER" } });
    vi.spyOn(HouseholdProject, "findOne").mockReturnValue(queryResult({ _id: projectId }));
    vi.spyOn(HouseholdStaff, "findOne").mockReturnValue(queryResult({ _id: staffId }));
    vi.spyOn(HouseholdStaff, "exists").mockResolvedValue(true);
    vi.spyOn(ProjectWorker, "exists").mockResolvedValue(true);
    vi.spyOn(ProjectAttendance, "exists").mockResolvedValue(true);
    await expect(create("attendance", staffId, familyId, {
      projectId, staffId, date: new Date("2026-03-01"), status: "PRESENT",
    })).rejects.toMatchObject({ code: "DUPLICATE_ATTENDANCE" });
  });

  it("rejects unauthorized family access before querying household data", async () => {
    vi.spyOn(familyAccess, "requireFamilyMembership").mockRejectedValue(new Error("not a family member"));
    await expect(getDashboard(staffId, familyId)).rejects.toThrow("not a family member");
  });

  it("requires a real date and caps list pagination", () => {
    expect(householdListQuerySchema.parse({ familyId }).page).toBe(1);
    expect(householdListQuerySchema.safeParse({ familyId, limit: 101 }).success).toBe(false);
    expect(householdListQuerySchema.safeParse({ familyId, dateFrom: "not-a-date" }).success).toBe(false);
  });

  it("requires an owner to correct existing attendance", async () => {
    vi.spyOn(familyAccess, "requireFamilyMembership").mockResolvedValue({ membership: { role: "MEMBER" } });
    vi.spyOn(HouseholdProject, "findOne").mockReturnValue(queryResult({ _id: projectId }));
    vi.spyOn(HouseholdStaff, "findOne").mockReturnValue(queryResult({ _id: staffId }));
    vi.spyOn(HouseholdStaff, "exists").mockResolvedValue(true);
    vi.spyOn(ProjectWorker, "exists").mockResolvedValue(true);
    vi.spyOn(ProjectAttendance, "findOne").mockReturnValue({ lean: () => Promise.resolve({
      _id: projectId, familyId, projectId, staffId, date: new Date("2026-03-01"), status: "PRESENT", dailyFeeSnapshot: 850,
    }) });
    await expect(update("attendance", staffId, familyId, projectId, { status: "HALF_DAY" }))
      .rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
  });

  it("caps staff payments at accrued wages while accepting partial payments", async () => {
    vi.spyOn(familyAccess, "requireFamilyMembership").mockResolvedValue({ membership: { role: "OWNER" } });
    const session = {
      withTransaction: vi.fn(async (callback) => callback()),
      endSession: vi.fn(),
    };
    vi.spyOn(mongoose, "startSession").mockResolvedValue(session);
    vi.spyOn(HouseholdProject, "findOne").mockReturnValue(queryResult({ _id: projectId }));
    vi.spyOn(HouseholdStaff, "findOne").mockReturnValue(queryResult({ _id: staffId }));
    vi.spyOn(ProjectAttendance, "find").mockReturnValue({
      session: () => ({ select: () => ({ lean: () => Promise.resolve([{ status: "HALF_DAY", dailyFeeSnapshot: 100 }]) }) }),
    });
    vi.spyOn(ProjectWorker, "updateOne").mockResolvedValue({ matchedCount: 1 });
    vi.spyOn(StaffPayment, "aggregate").mockReturnValue({ session: () => Promise.resolve([]) });
    await expect(create("payments", staffId, familyId, {
      projectId, staffId, paymentDate: new Date("2026-03-01"), amount: 51,
    })).rejects.toMatchObject({ code: "PAYMENT_EXCEEDS_PAYABLE" });
    const createPayment = vi.spyOn(StaffPayment, "create").mockImplementation(async (values) => [{ toObject: () => values[0] }]);
    const result = await create("payments", staffId, familyId, {
      projectId, staffId, paymentDate: new Date("2026-03-01"), amount: 40,
    });
    expect(result.amount).toBe(40);
    expect(createPayment).toHaveBeenCalledOnce();
  });
});

describe("materials, expenses, and project reports", () => {
  it("rejects material usage above a purchase and negative stock", async () => {
    expect(householdSchemas.purchases.create.safeParse({
      projectId, materialId: staffId, quantityPurchased: 2, quantityUsed: 3,
      purchasePrice: 12, purchaseDate: "2026-03-01",
    }).success).toBe(false);
    expect(householdSchemas.purchases.create.safeParse({
      projectId, materialId: staffId, quantityPurchased: 2, quantityUsed: 0,
      purchasePrice: 12, paidAmount: 25, purchaseDate: "2026-03-01",
    }).success).toBe(false);
    const material = new HouseholdMaterial({
      familyId, name: "Paint", category: "Paint", unit: "Litre", currentStock: -1,
    });
    await expect(material.validate()).rejects.toThrow();
  });

  it("derives payment status and rejects expense overpayment", () => {
    const base = { projectId, category: "TRANSPORTATION", description: "Delivery", amount: 100, date: "2026-03-01" };
    expect(householdSchemas.expenses.create.safeParse({ ...base, paidAmount: 50 }).success).toBe(true);
    expect(expensePaymentStatus(100, 50)).toBe("PARTIAL");
    expect(expensePaymentStatus(100, 100)).toBe("PAID");
    expect(expensePaymentStatus(100, 0)).toBe("PENDING");
    expect(householdSchemas.expenses.create.safeParse({ ...base, paidAmount: 101 }).success).toBe(false);
  });

  it("prevents duplicate counting of material purchases and distinguishes wages from payments", () => {
    expect(calculateHouseholdTotals({
      labour: 1000, materials: 250, materialsPaid: 250,
      expenses: 80, staffPaid: 400, expensePaid: 30,
    })).toEqual({
      labour: 1000, materials: 250, expenses: 80,
      totalProjectExpenses: 1330, totalAmountPaid: 680, outstandingAmount: 650,
    });
  });

  it("declares family-scoped uniqueness indexes for staff and daily project attendance", () => {
    expect(HouseholdStaff.schema.indexes()).toContainEqual([
      { familyId: 1, normalizedMobile: 1 },
      expect.objectContaining({ unique: true }),
    ]);
    expect(ProjectAttendance.schema.indexes()).toContainEqual([
      { familyId: 1, projectId: 1, staffId: 1, date: 1 },
      expect.objectContaining({ unique: true, partialFilterExpression: { isActive: true } }),
    ]);
    expect(ProjectWorker.schema.indexes()).toContainEqual([
      { familyId: 1, projectId: 1, staffId: 1 },
      expect.objectContaining({ unique: true, partialFilterExpression: { isActive: true } }),
    ]);
    expect(ProjectMaterial.schema.indexes().length).toBeGreaterThan(0);
  });

  it("keeps historical soft-delete fields instead of removing records", () => {
    const doc = new HouseholdProject({ familyId, name: "Repair", category: "Plumbing", startDate: new Date() });
    expect(doc.isActive).toBe(true);
    expect(doc.deactivatedAt).toBeNull();
  });
});

