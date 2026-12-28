import { afterEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import Family from "@/models/Family";
import FamilyMembership from "@/models/FamilyMembership";
import Task from "@/models/Task";
import Event from "@/models/Event";
import Vendor from "@/models/Vendor";
import ShoppingItem from "@/models/ShoppingItem";
import * as authRepository from "@/modules/auth/auth.repository";
import * as authService from "@/modules/auth/auth.service";
import { ApiError } from "@/errors/api-error";
import { toApiError } from "@/errors/error-handler";
import { authenticate } from "@/middleware/authenticate";
import { loginSchema, registerSchema } from "@/modules/auth/auth.validation";
import { resourceSchemas, resourceListQuerySchema } from "@/modules/resources/resource.validation";
import * as resourceRepository from "@/modules/resources/resource.repository";
import { getResourceDefinition } from "@/modules/resources/resource-definitions";
import {
  create as createResource, createBudgetSummary, list as listResources, remove as removeResource,
  update as updateResource,
} from "@/modules/resources/resource.service";
import { paginationMeta, paginationOptions, parseObjectId } from "@/utils/pagination";
import {
  createWorkspaceRecord, deleteWorkspaceRecord, editWorkspaceRecord,
  apiRequest, fetchEventRelatedRecords, fetchWorkspaceData, fetchWorkspaceRecord, workspaceRecordFormValues,
} from "@/lib/family-api";
import { workspaceConfig } from "@/data/workspaces";
import { formatCurrency, sumCurrencyAmounts } from "@/lib/utils";

const validId = "64a000000000000000000001";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("authentication validation", () => {
  it("requires strong passwords and rejects ownership fields", () => {
    expect(registerSchema.safeParse({
      name: "Riya Sharma",
      email: "riya@example.com",
      password: "short",
    }).success).toBe(false);
    expect(registerSchema.safeParse({
      name: "Riya Sharma",
      email: "riya@example.com",
      password: "this-is-a-long-secure-password",
      familyId: validId,
    }).success).toBe(false);
    expect(loginSchema.safeParse({
      email: "RIYA@example.com",
      password: "secure-password",
    }).data.email).toBe("riya@example.com");
  });
});

describe("authentication service", () => {
  it("hashes registered passwords and creates an owner family membership", async () => {
    vi.stubEnv("APP_URL", "http://localhost:3000");
    vi.stubEnv("JWT_SECRET", "test-secret-that-is-at-least-thirty-two-characters");
    vi.stubEnv("MONGODB_URI", "mongodb://localhost/test");
    const user = {
      _id: new mongoose.Types.ObjectId(validId),
      name: "Riya Sharma",
      email: "riya@example.com",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    };
    const family = { _id: new mongoose.Types.ObjectId("64a000000000000000000002"), name: "Sharmas" };
    const transaction = { withTransaction: vi.fn(async (callback) => callback()), endSession: vi.fn() };
    vi.spyOn(mongoose, "startSession").mockResolvedValue(transaction);
    const createUser = vi.spyOn(authRepository, "createUser").mockImplementation(async (values) => ({
      ...user,
      passwordHash: values.passwordHash,
    }));
    const createFamily = vi.spyOn(authRepository, "createFamily").mockResolvedValue(family);
    const createMembership = vi.spyOn(authRepository, "createMembership").mockResolvedValue({});
    vi.spyOn(authRepository, "createSession").mockResolvedValue({});

    const result = await authService.register({
      name: user.name,
      email: user.email,
      password: "a-unique-test-password",
    });

    const passwordHash = createUser.mock.calls[0][0].passwordHash;
    expect(passwordHash).not.toBe("a-unique-test-password");
    expect(await bcrypt.compare("a-unique-test-password", passwordHash)).toBe(true);
    expect(createFamily).toHaveBeenCalledWith(
      { name: "Riya Sharma's Family", createdBy: user._id },
      transaction,
    );
    expect(createMembership).toHaveBeenCalledWith(
      { userId: user._id, familyId: family._id, role: "OWNER" },
      transaction,
    );
    expect(transaction.endSession).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      user: { id: String(user._id), email: user.email },
      family: { id: String(family._id), role: "OWNER" },
    });
    expect(typeof result.token).toBe("string");
  });

  it("authenticates matching passwords, rejects incorrect ones, and revokes sessions", async () => {
    vi.stubEnv("APP_URL", "http://localhost:3000");
    vi.stubEnv("JWT_SECRET", "test-secret-that-is-at-least-thirty-two-characters");
    vi.stubEnv("MONGODB_URI", "mongodb://localhost/test");
    const user = {
      _id: new mongoose.Types.ObjectId(validId),
      name: "Riya Sharma",
      email: "riya@example.com",
      passwordHash: await bcrypt.hash("correct-test-password", 4),
      tokenVersion: 0,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    };
    vi.spyOn(authRepository, "findUserByEmail").mockResolvedValue(user);
    vi.spyOn(authRepository, "createSession").mockResolvedValue({});
    let revoked = false;
    vi.spyOn(authRepository, "findActiveSession").mockImplementation(async () => !revoked);
    vi.spyOn(authRepository, "findUserById").mockResolvedValue(user);
    vi.spyOn(authRepository, "revokeSession").mockImplementation(async () => {
      revoked = true;
    });

    const result = await authService.login({ email: user.email, password: "correct-test-password" });
    const request = { cookies: { get: () => ({ value: result.token }) } };
    expect(await authService.getSessionUser(request)).toMatchObject({
      id: String(user._id),
      email: user.email,
    });
    await expect(authService.login({ email: user.email, password: "incorrect-test-password" }))
      .rejects.toMatchObject({ status: 401, code: "INVALID_CREDENTIALS" });
    await authService.revokeCurrentSession(request);
    expect(authRepository.revokeSession).toHaveBeenCalledOnce();
    expect(await authService.getSessionUser(request)).toBeNull();
  });
});

describe("resource validation", () => {
  it("rejects unknown fields and invalid event date ranges", () => {
    expect(resourceSchemas.familyMembers.create.safeParse({
      name: "Riya Sharma",
      relationship: "Daughter",
      familyId: validId,
    }).success).toBe(false);
    expect(resourceSchemas.events.create.safeParse({
      title: "Wedding",
      eventType: "MARRIAGE",
      startDate: "2026-12-12",
      endDate: "2026-12-11",
    }).success).toBe(false);
  });

  it("accepts currency amounts only to two decimal places", () => {
    const expense = {
      eventId: validId,
      title: "Venue deposit",
      category: "Venue",
      date: "2026-12-12",
      amount: 125.25,
    };
    expect(resourceSchemas.expenses.create.safeParse(expense).success).toBe(true);
    expect(resourceSchemas.expenses.create.safeParse({ ...expense, amount: 125.251 }).success).toBe(false);
    expect(resourceSchemas.shopping.create.safeParse({
      name: "Flowers",
      actualPrice: 125.25,
    }).success).toBe(true);
    expect(resourceSchemas.shopping.create.safeParse({
      name: "Flowers",
      actualPrice: 125.251,
    }).success).toBe(false);
  });

  it("validates the supported shopping types and requires an event for event shopping", async () => {
    const base = { name: "Groceries" };
    expect(resourceSchemas.shopping.create.parse(base).shoppingType).toBe("DAILY");
    for (const shoppingType of ["DAILY", "WEEKLY", "MONTHLY", "HOUSEHOLD"]) {
      expect(resourceSchemas.shopping.create.safeParse({ ...base, shoppingType }).success).toBe(true);
    }
    expect(resourceSchemas.shopping.create.safeParse({ ...base, shoppingType: "EVENT" }).success).toBe(false);
    expect(resourceSchemas.shopping.create.safeParse({
      ...base,
      shoppingType: "EVENT",
      relatedEvent: validId,
    }).success).toBe(true);
    expect(resourceSchemas.shopping.create.safeParse({ ...base, shoppingType: "YEARLY" }).success).toBe(false);
    expect(resourceListQuerySchema.safeParse({ familyId: validId, shoppingType: "WEEKLY" }).success).toBe(true);

    const record = new ShoppingItem({ familyId: validId, name: "Groceries", shoppingType: "MONTHLY" });
    await expect(record.validate()).resolves.toBeUndefined();
    expect(record.shoppingType).toBe("MONTHLY");
  });

  it("accepts trimmed custom event and vendor categories through validation and Mongoose", async () => {
    const event = {
      title: "Family celebration",
      eventType: " Naming Ceremony ",
      startDate: "2026-12-12",
    };
    const vendor = {
      eventId: validId,
      name: "Local artist",
      category: "  Live folk music  ",
    };

    expect(resourceSchemas.events.create.parse(event).eventType).toBe("Naming Ceremony");
    expect(resourceSchemas.vendors.create.parse(vendor).category).toBe("Live folk music");
    expect(resourceListQuerySchema.safeParse({
      familyId: validId,
      eventType: "Naming Ceremony",
    }).success).toBe(true);

    const savedEvent = new Event({
      ...event,
      familyId: validId,
      createdBy: validId,
    });
    const savedVendor = new Vendor({ ...vendor, familyId: validId });
    await expect(savedEvent.validate()).resolves.toBeUndefined();
    await expect(savedVendor.validate()).resolves.toBeUndefined();
    expect(savedEvent.eventType).toBe("Naming Ceremony");
    expect(savedVendor.category).toBe("Live folk music");
  });

  it("validates pagination, filter query fields, and object identifiers", () => {
    expect(resourceListQuerySchema.safeParse({ familyId: validId, page: "2", limit: "25" }).success).toBe(true);
    expect(resourceListQuerySchema.safeParse({ familyId: validId, limit: "101" }).success).toBe(false);
    expect(resourceListQuerySchema.safeParse({ familyId: validId, unsafe: "1" }).success).toBe(false);
    expect(parseObjectId(validId, "familyId")).toBe(validId);
    expect(() => parseObjectId("not-an-id", "familyId")).toThrow(ApiError);
  });

  it("uses safe bounded pagination metadata and sort values", () => {
    expect(paginationOptions({ page: 3, limit: 10, sortBy: "createdAt", sortOrder: "asc" }))
      .toEqual({ skip: 20, limit: 10, sort: { createdAt: 1, _id: 1 } });
    expect(paginationMeta({ page: 2, limit: 10, total: 21 }))
      .toEqual({ page: 2, limit: 10, total: 21, totalPages: 3 });
  });
});

describe("family isolation and auth errors", () => {
  it("stops a list request before repository access when membership is missing", async () => {
    vi.spyOn(FamilyMembership, "findOne").mockReturnValue({ lean: async () => null });
    const repositorySpy = vi.spyOn(resourceRepository, "listDocuments");
    await expect(listResources("tasks", validId, {
      familyId: validId,
      page: 1,
      limit: 20,
      sortBy: "createdAt",
      sortOrder: "desc",
    })).rejects.toMatchObject({ status: 403, code: "FAMILY_ACCESS_DENIED" });
    expect(repositorySpy).not.toHaveBeenCalled();
  });

  it("injects the authorized family on create and scopes updates to that family", async () => {
    vi.spyOn(FamilyMembership, "findOne").mockReturnValue({
      lean: async () => ({ userId: validId, familyId: validId, role: "MEMBER" }),
    });
    vi.spyOn(Family, "findById").mockReturnValue({
      select: () => ({ lean: async () => ({ _id: validId, name: "Sharmas" }) }),
    });
    const insertSpy = vi.spyOn(resourceRepository, "insertDocument").mockResolvedValue({ _id: "created" });
    const findSpy = vi.spyOn(resourceRepository, "findDocument").mockResolvedValue({
      _id: "record",
      familyId: validId,
      name: "Milk",
    });
    const updateSpy = vi.spyOn(resourceRepository, "updateDocument").mockResolvedValue({
      _id: "record",
      familyId: validId,
      name: "Oat milk",
    });

    await createResource("shopping", validId, validId, {
      name: "Milk",
      quantity: "1",
      estimatedPrice: 3.5,
      status: "PENDING",
    });
    expect(insertSpy).toHaveBeenCalledWith(
      expect.objectContaining({ model: expect.any(Function) }),
      expect.objectContaining({ familyId: validId, name: "Milk" }),
    );

    await updateResource("shopping", validId, validId, validId, {
      name: "Oat milk",
    });
    expect(findSpy).toHaveBeenCalledWith(expect.objectContaining({ model: expect.any(Function) }), validId, validId, undefined);
    expect(updateSpy).toHaveBeenCalledWith(expect.objectContaining({ model: expect.any(Function) }), validId, validId, { name: "Oat milk" }, undefined);
  });

  it("requires a related event when shopping is switched to event type", async () => {
    vi.spyOn(FamilyMembership, "findOne").mockReturnValue({
      lean: async () => ({ userId: validId, familyId: validId, role: "MEMBER" }),
    });
    vi.spyOn(Family, "findById").mockReturnValue({
      select: () => ({ lean: async () => ({ _id: validId, name: "Sharmas" }) }),
    });
    const findSpy = vi.spyOn(resourceRepository, "findDocument").mockResolvedValue({
      _id: validId,
      familyId: validId,
      shoppingType: "DAILY",
    });
    const updateSpy = vi.spyOn(resourceRepository, "updateDocument").mockResolvedValue({
      _id: validId,
      familyId: validId,
      shoppingType: "DAILY",
    });

    await expect(updateResource("shopping", validId, validId, validId, { shoppingType: "EVENT" }))
      .rejects.toMatchObject({ status: 400, code: "EVENT_REQUIRED" });
    expect(updateSpy).not.toHaveBeenCalled();

    findSpy.mockResolvedValue({
      _id: validId,
      familyId: validId,
      shoppingType: "EVENT",
      relatedEvent: validId,
    });
    await expect(updateResource("shopping", validId, validId, validId, { status: "PURCHASED" }))
      .resolves.toMatchObject({ shoppingType: "DAILY" });
  });

  it("prevents deleting a family profile with assigned records", async () => {
    vi.spyOn(FamilyMembership, "findOne").mockReturnValue({
      lean: async () => ({ userId: validId, familyId: validId, role: "MEMBER" }),
    });
    vi.spyOn(Family, "findById").mockReturnValue({
      select: () => ({ lean: async () => ({ _id: validId, name: "Sharmas" }) }),
    });
    vi.spyOn(resourceRepository, "findDocument").mockResolvedValue({
      _id: validId,
      familyId: validId,
      name: "Riya Sharma",
    });
    const assignmentSpy = vi.spyOn(Task, "exists").mockResolvedValue({ _id: validId });
    const deleteSpy = vi.spyOn(resourceRepository, "deleteDocument");

    await expect(removeResource("familyMembers", validId, validId, validId))
      .rejects.toMatchObject({ status: 409, code: "FAMILY_MEMBER_HAS_ASSIGNMENTS" });
    expect(assignmentSpy).toHaveBeenCalledWith({ familyId: validId, assignedTo: validId });
    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it("applies safe search, family, filter, sort, and pagination conditions", async () => {
    const definition = getResourceDefinition("tasks");
    const chain = {
      sort: vi.fn(() => chain),
      skip: vi.fn(() => chain),
      limit: vi.fn(() => chain),
      lean: vi.fn(async () => []),
    };
    const findSpy = vi.spyOn(Task, "find").mockReturnValue(chain);
    vi.spyOn(Task, "countDocuments").mockResolvedValue(0);
    await resourceRepository.listDocuments(definition, validId, {
      page: 2,
      limit: 10,
      sortBy: "dueDate",
      sortOrder: "asc",
      search: "a.*",
      status: "TODO",
      priority: "HIGH",
    });
    const filter = findSpy.mock.calls[0][0];
    expect(filter.familyId).toBe(validId);
    expect(filter.status).toBe("TODO");
    expect(filter.priority).toBe("HIGH");
    expect(filter.$or[0].title.test("task a.*")).toBe(true);
    expect(filter.$or[0].title.test("task abc")).toBe(false);
    expect(chain.skip).toHaveBeenCalledWith(10);
    expect(chain.limit).toHaveBeenCalledWith(10);
    expect(chain.sort).toHaveBeenCalledWith({ dueDate: 1, _id: 1 });
  });

  it("rejects unauthenticated requests before requiring MongoDB configuration", async () => {
    const request = { cookies: { get: () => undefined } };
    await expect(authenticate(request)).rejects.toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
  });

  it("does not return internal error messages to API clients", () => {
    const logger = vi.spyOn(console, "error").mockImplementation(() => {});
    const mapped = toApiError(new Error("mongodb://private-host/secret"));
    expect(mapped.status).toBe(500);
    expect(mapped.message).toBe("An unexpected error occurred");
    expect(JSON.stringify(mapped)).not.toContain("private-host");
    expect(logger).toHaveBeenCalledWith("[api] unexpected error", "Error");
  });

  it("explains duplicate registration emails without exposing database details", () => {
    const mapped = toApiError({
      code: 11000,
      keyPattern: { email: 1 },
      keyValue: { email: "private@example.com" },
      message: "duplicate key from private database",
    });
    expect(mapped).toMatchObject({
      status: 409,
      code: "EMAIL_ALREADY_EXISTS",
      message: "An account with this email already exists",
    });
    expect(JSON.stringify(mapped)).not.toContain("private@example.com");
  });
});

describe("budget aggregation presentation", () => {
  it("calculates precise totals and category breakdown from aggregated records", () => {
    expect(createBudgetSummary(1000, [
      { _id: "Venue", total: 125.1, count: 2 },
      { _id: "Catering", total: 0.2, count: 1 },
    ])).toEqual({
      estimatedBudget: 1000,
      totalExpenses: 125.3,
      remainingAmount: 874.7,
      categories: [
        { category: "Venue", total: 125.1, count: 2 },
        { category: "Catering", total: 0.2, count: 1 },
      ],
    });
  });

  describe("INR formatting", () => {
    it("formats rupees with Indian digit grouping and two decimal places", () => {
      expect(formatCurrency(123456.78)).toBe("₹1,23,456.78");
      expect(formatCurrency(null)).toBe("₹0.00");
    });

    it("sums monetary values in paise and rejects invalid amounts", () => {
      expect(sumCurrencyAmounts([0.1, 0.2])).toBe(0.3);
      expect(() => formatCurrency(Number.NaN)).toThrow(TypeError);
    });
  });

  describe("workspace API persistence flow", () => {
    it("surfaces an actionable error when a family API request times out", async () => {
      vi.useFakeTimers();
      vi.stubGlobal("fetch", vi.fn((_, { signal }) => new Promise((resolve, reject) => {
        signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
      })));

      const request = expect(apiRequest("/api/family-members")).rejects.toThrow("The request timed out.");
      try {
        await vi.advanceTimersByTimeAsync(15000);
        await request;
      } finally {
        vi.useRealTimers();
      }
    });

    it("sends trimmed custom values for every configured Other dropdown", async () => {
      const fetchMock = vi.fn(async (_path, options) => ({
        ok: true,
        json: async () => ({
          success: true,
          data: { _id: validId, ...JSON.parse(options.body) },
        }),
      }));
      vi.stubGlobal("fetch", fetchMock);
      const custom = (value) => ({ category: "Other", otherValue: `  ${value}  ` });

      const records = [];
      records.push(await createWorkspaceRecord("members", validId, { title: "Asha", ...custom("Cousin") }));
      records.push(await createWorkspaceRecord("events", validId, { title: "Family day", ...custom("Naming Ceremony"), date: "2026-12-12" }));
      records.push(await createWorkspaceRecord("budget", validId, { title: "Artist", eventId: validId, ...custom("Live music"), amount: "250", date: "2026-12-12" }));
      records.push(await createWorkspaceRecord("vendors", validId, { title: "Artist", eventId: validId, ...custom("Folk music") }));
      records.push(await createWorkspaceRecord("shopping", validId, { title: "Milk", ...custom("Pet Supplies") }));

      const payloads = fetchMock.mock.calls.map(([, options]) => JSON.parse(options.body));
      expect(payloads.map((payload) => payload.relationship || payload.eventType || payload.category)).toEqual([
        "Cousin",
        "Naming Ceremony",
        "Live music",
        "Folk music",
        "Pet Supplies",
      ]);
      expect(records.map((record) => record.category)).toEqual([
        "Cousin",
        "Naming Ceremony",
        "Live music",
        "Folk music",
        "Pet Supplies",
      ]);
      expect(payloads[4].shoppingType).toBe("DAILY");
    });

    it("persists event shopping type and its related event", async () => {
      const fetchMock = vi.fn(async (_path, options) => ({
        ok: true,
        json: async () => ({ success: true, data: { _id: validId, ...JSON.parse(options.body) } }),
      }));
      vi.stubGlobal("fetch", fetchMock);
      await createWorkspaceRecord("shopping", validId, {
        title: "Table flowers",
        shoppingType: "Event",
        relatedEvent: validId,
      });

      expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
        name: "Table flowers",
        shoppingType: "EVENT",
        relatedEvent: validId,
      });
    });

    it("restores persisted custom values for editing and uses predefined values after switching", async () => {
      const examples = [
        ["members", { relationship: "Cousin" }],
        ["events", { eventType: "Naming Ceremony" }],
        ["budget", { category: "Live music" }],
        ["vendors", { category: "Folk music" }],
        ["shopping", { category: "Pet Supplies" }],
      ];
      for (const [workspace, fields] of examples) {
        expect(workspaceRecordFormValues(workspace, { raw: fields })).toMatchObject({
          category: "Other",
          otherValue: Object.values(fields)[0],
        });
      }

      const fetchMock = vi.fn(async (_path, options) => ({
        ok: true,
        json: async () => ({
          success: true,
          data: { _id: validId, name: "Milk", category: "Groceries", ...JSON.parse(options.body) },
        }),
      }));
      vi.stubGlobal("fetch", fetchMock);
      await editWorkspaceRecord("shopping", validId, { id: validId }, {
        title: "Milk",
        category: "Groceries",
        otherValue: "Pet Supplies",
      });
      expect(JSON.parse(fetchMock.mock.calls[0][1].body).category).toBe("Groceries");
    });

    it("defines contextual labels and required validation for every required Other dropdown", () => {
      const expected = {
        members: "Specify relationship",
        events: "Specify event type",
        budget: "Specify category",
        vendors: "Specify category",
        shopping: "Specify category",
      };
      for (const [workspace, label] of Object.entries(expected)) {
        const field = workspaceConfig[workspace].fields.find((item) => item.name === "category");
        expect(field.otherLabel).toBe(label);
        expect(field.options.some((option) => /^other$/i.test(option))).toBe(true);
      }
      expect(workspaceConfig.members.fields.find((item) => item.name === "category").required).toBe(true);
      expect(workspaceConfig.events.fields.find((item) => item.name === "category").required).toBe(true);
      expect(workspaceConfig.budget.fields.find((item) => item.name === "category").required).toBe(true);
      expect(workspaceConfig.vendors.fields.find((item) => item.name === "category").required).toBe(true);
    });

    it("posts expenses with the selected family and event, then normalizes the response", async () => {
      const fetchMock = vi.fn(async () => ({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            _id: validId,
            familyId: validId,
            eventId: validId,
            title: "Venue deposit",
            category: "Venue",
            amount: 125.5,
            date: "2026-12-12T00:00:00.000Z",
            paymentStatus: "PENDING",
          },
        }),
      }));
      vi.stubGlobal("fetch", fetchMock);

      const created = await createWorkspaceRecord("budget", validId, {
        title: "Venue deposit",
        eventId: validId,
        category: "Venue",
        amount: "125.50",
        date: "2026-12-12",
      });

      expect(fetchMock).toHaveBeenCalledOnce();
      expect(fetchMock.mock.calls[0][0]).toBe(`/api/expenses?familyId=${validId}`);
      expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
        eventId: validId,
        title: "Venue deposit",
        category: "Venue",
        amount: 125.5,
        date: "2026-12-12",
        paymentStatus: "PENDING",
      });
      expect(created).toMatchObject({ id: validId, title: "Venue deposit", amount: 125.5, status: "Pending" });
    });

    it("loads persisted family members and surfaces failed API responses", async () => {
      const fetchMock = vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ success: true, data: [{ _id: validId, name: "Riya Sharma", relationship: "Daughter" }] }),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 503,
          json: async () => ({ success: false, message: "Database service is unavailable" }),
        });
      vi.stubGlobal("fetch", fetchMock);

      const result = await fetchWorkspaceData("members", validId);
      expect(result.records).toEqual([expect.objectContaining({ id: validId, title: "Riya Sharma", category: "Daughter" })]);
      await expect(fetchWorkspaceData("members", validId)).rejects.toThrow("Database service is unavailable");
    });

    it("loads Event Planning functions through each event's family-scoped API", async () => {
      const eventId = "64a000000000000000000002";
      const functionId = "64a000000000000000000003";
      const fetchMock = vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ success: true, data: [{ _id: eventId, title: "Wedding", startDate: "2026-12-12" }] }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            success: true,
            data: [{
              _id: functionId, eventId, name: "Welcome dinner", date: "2026-12-11",
              startTime: "18:00", endTime: "20:00", venue: "Garden", description: "Family dinner",
            }],
          }),
        });
      vi.stubGlobal("fetch", fetchMock);

      const result = await fetchWorkspaceData("planning", validId);

      expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
        `/api/events?familyId=${validId}&limit=100&sortBy=createdAt&sortOrder=desc`,
        `/api/events/${eventId}/functions?familyId=${validId}&limit=100&sortBy=createdAt&sortOrder=desc`,
      ]);
      expect(result.records[0]).toMatchObject({
        id: functionId,
        title: "Welcome dinner",
        detail: "Wedding",
        time: "18:00 – 20:00",
      });
    });

    it("loads event-linked records from the family-scoped resource APIs", async () => {
      const eventId = "64a000000000000000000002";
      const fetchMock = vi.fn(async () => ({
        ok: true,
        json: async () => ({ success: true, data: [] }),
      }));
      vi.stubGlobal("fetch", fetchMock);

      const result = await fetchEventRelatedRecords(validId, eventId);

      expect(Object.keys(result)).toEqual([
        "functions", "guests", "expenses", "vendors", "checklist", "schedule", "tasks", "reminders", "shopping",
      ]);
      expect(fetchMock).toHaveBeenCalledTimes(9);
      expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(expect.arrayContaining([
        `/api/events/${eventId}/functions?familyId=${validId}&limit=100&sortBy=createdAt&sortOrder=desc`,
        `/api/guests?familyId=${validId}&limit=100&sortBy=createdAt&sortOrder=desc&eventId=${eventId}`,
        `/api/tasks?familyId=${validId}&limit=100&sortBy=createdAt&sortOrder=desc&relatedEvent=${eventId}`,
        `/api/shopping?familyId=${validId}&limit=100&sortBy=createdAt&sortOrder=desc&relatedEvent=${eventId}`,
      ]));
    });

    it("gets, edits, and deletes nested records with the correct event and family scope", async () => {
      const eventId = "64a000000000000000000002";
      const functionId = "64a000000000000000000003";
      const rawRecord = { id: functionId, eventId };
      const fetchMock = vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ success: true, data: { _id: functionId, eventId, name: "Dinner", date: "2026-12-12" } }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ success: true, data: { _id: functionId, eventId, name: "Welcome dinner", date: "2026-12-12" } }),
        })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ success: true, data: null }) });
      vi.stubGlobal("fetch", fetchMock);

      await fetchWorkspaceRecord("planning", validId, rawRecord);
      await editWorkspaceRecord("planning", validId, rawRecord, {
        title: "Welcome dinner", date: "2026-12-12", startTime: "", endTime: "",
        detail: "", description: "",
      });
      await deleteWorkspaceRecord("planning", validId, rawRecord);

      expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
        `/api/events/${eventId}/functions/${functionId}?familyId=${validId}`,
        `/api/events/${eventId}/functions/${functionId}?familyId=${validId}`,
        `/api/events/${eventId}/functions/${functionId}?familyId=${validId}`,
      ]);
      expect(fetchMock.mock.calls[1][1].method).toBe("PATCH");
      expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({
        name: "Welcome dinner", date: "2026-12-12",
      });
      expect(fetchMock.mock.calls[2][1].method).toBe("DELETE");
    });

    it("persists shopping actual prices through the PATCH API", async () => {
      const fetchMock = vi.fn(async () => ({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            _id: validId, name: "Flowers", estimatedPrice: 500,
            actualPrice: 450, quantity: "2", status: "PURCHASED",
          },
        }),
      }));
      vi.stubGlobal("fetch", fetchMock);

      const result = await editWorkspaceRecord("shopping", validId, { id: validId }, {
        title: "Flowers", category: "Decor", amount: "500", actualPrice: "450",
        quantity: "2", assignedTo: "", status: "PURCHASED", notes: "",
      });

      expect(fetchMock.mock.calls[0][0]).toBe(`/api/shopping/${validId}?familyId=${validId}`);
      expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
        name: "Flowers", estimatedPrice: 500, actualPrice: 450, status: "PURCHASED",
      });
      expect(result.raw.actualPrice).toBe(450);
    });
  });
});
