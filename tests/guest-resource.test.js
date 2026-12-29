import { afterEach, describe, expect, it, vi } from "vitest";
import Guest from "@/models/Guest";
import FamilyMember from "@/models/FamilyMember";
import { getResourceDefinition } from "@/modules/resources/resource-definitions";
import { listDocuments } from "@/modules/resources/resource.repository";
import { notifyToast, TOAST_EVENT } from "@/lib/toast-events";
import { apiRequest, workspaceRecordFormValues } from "@/lib/family-api";

const familyId = "64a000000000000000000001";
const eventId = "64a000000000000000000002";
const memberId = "64a000000000000000000003";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function makeDataQuery(data = []) {
  return {
    setOptions: vi.fn(),
    populate: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(data),
  };
}

function makeCountQuery(result) {
  const query = Promise.resolve(result);
  query.setOptions = vi.fn();
  return query;
}

function mockGuestQueries({ totals = {}, data = [] } = {}) {
  const filters = [];
  vi.spyOn(Guest, "find").mockImplementation(() => makeDataQuery(data));
  vi.spyOn(Guest, "countDocuments").mockImplementation((filter) => {
    filters.push(filter);
    return makeCountQuery(filter.rsvpStatus ? totals[filter.rsvpStatus] || 0 : totals.all || 0);
  });
  return filters;
}

describe("guest resource filtering and summaries", () => {
  it("counts the complete filtered dataset independently of the current page", async () => {
    const countFilters = mockGuestQueries({
      totals: { all: 15, PENDING: 7, CONFIRMED: 5, DECLINED: 3 },
    });
    const result = await listDocuments(
      getResourceDefinition("guests"),
      familyId,
      { page: 2, limit: 10, sortBy: "createdAt", sortOrder: "desc", inactive: false },
    );

    expect(result.summary).toEqual({
      total: 15,
      byStatus: { PENDING: 7, CONFIRMED: 5, DECLINED: 3 },
    });
    expect(result.total).toBe(15);
    expect(countFilters).toHaveLength(4);
    expect(countFilters.every((filter) => !("skip" in filter) && !("limit" in filter))).toBe(true);
  });

  it("combines event, unassigned-family-member, and search filters without breaking eventIds", async () => {
    const dataQuery = makeDataQuery();
    vi.spyOn(Guest, "find").mockReturnValue(dataQuery);
    vi.spyOn(Guest, "countDocuments").mockImplementation((filter) => makeCountQuery(filter.rsvpStatus ? 1 : 3));
    vi.spyOn(FamilyMember, "find").mockReturnValue({
      select: () => ({ lean: async () => [{ _id: memberId }] }),
    });

    await listDocuments(
      getResourceDefinition("guests"),
      familyId,
      {
        page: 2, limit: 10, sortBy: "createdAt", sortOrder: "desc", inactive: false,
        eventId, familyMemberId: "unassigned", search: "Morgan",
      },
    );

    const filter = Guest.find.mock.calls[0][0];
    expect(dataQuery.skip).toHaveBeenCalledWith(10);
    expect(filter.familyMemberId).toBeNull();
    expect(filter.eventId).toBeUndefined();
    expect(filter.$and).toEqual(expect.arrayContaining([
      expect.objectContaining({
        $or: expect.arrayContaining([
          { eventIds: eventId },
          {
            $and: [
              { eventId },
              { $or: [{ eventIds: { $exists: false } }, { eventIds: { $size: 0 } }] },
            ],
          },
        ]),
      }),
      expect.objectContaining({
        $or: expect.arrayContaining([
          { name: /Morgan/i },
          { phone: /Morgan/i },
          { email: /Morgan/i },
          { group: /Morgan/i },
          { familyMemberId: { $in: [memberId] } },
        ]),
      }),
    ]));
  });

  it("keeps status counts constrained by the selected RSVP status", async () => {
    mockGuestQueries({
      totals: { all: 4, PENDING: 0, CONFIRMED: 4, DECLINED: 0 },
    });
    const result = await listDocuments(
      getResourceDefinition("guests"),
      familyId,
      { page: 1, limit: 10, sortBy: "createdAt", sortOrder: "desc", inactive: false, rsvpStatus: "CONFIRMED" },
    );

    expect(result.summary).toEqual({
      total: 4,
      byStatus: { PENDING: 0, CONFIRMED: 4, DECLINED: 0 },
    });
  });

  it("preserves multi-event and legacy eventId associations while editing guests", () => {
    expect(workspaceRecordFormValues("guests", {
      raw: { eventIds: [eventId], eventId: memberId },
    }).eventIds).toEqual([eventId, memberId]);
    expect(workspaceRecordFormValues("guests", {
      raw: { eventIds: [], eventId },
    }).eventIds).toEqual([eventId]);
  });

  it("returns empty inactive summaries without counting records from the active list", async () => {
    const countFilters = mockGuestQueries();
    const result = await listDocuments(
      getResourceDefinition("guests"),
      familyId,
      { page: 1, limit: 10, sortBy: "createdAt", sortOrder: "desc", inactive: true, eventId },
    );

    expect(Guest.find.mock.calls[0][0].isActive).toBe(false);
    expect(countFilters.every((filter) => filter.isActive === false)).toBe(true);
    expect(result.summary).toEqual({
      total: 0,
      byStatus: { PENDING: 0, CONFIRMED: 0, DECLINED: 0 },
    });
  });
});

describe("toast event dispatch", () => {
  it("publishes typed notifications for the global toaster", () => {
    const dispatched = [];
    vi.stubGlobal("window", { dispatchEvent: (event) => dispatched.push(event) });
    vi.stubGlobal("CustomEvent", class {
      constructor(type, options) {
        this.type = type;
        this.detail = options.detail;
      }
    });

    notifyToast("success", "Guest created successfully.");

    expect(dispatched).toHaveLength(1);
    expect(dispatched[0]).toMatchObject({
      type: TOAST_EVENT,
      detail: { type: "success", title: "Guest created successfully." },
    });
  });

  it("publishes safe backend failures as error notifications", async () => {
    const dispatched = [];
    vi.stubGlobal("window", { dispatchEvent: (event) => dispatched.push(event) });
    vi.stubGlobal("CustomEvent", class {
      constructor(type, options) {
        this.type = type;
        this.detail = options.detail;
      }
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      success: false,
      message: "Guest update rejected.",
    }, { status: 400 })));

    await expect(apiRequest("/api/guests/record", { method: "PATCH", body: { name: "Guest" } }))
      .rejects.toThrow("Guest update rejected.");

    expect(dispatched).toHaveLength(1);
    expect(dispatched[0]).toMatchObject({
      detail: { type: "error", title: "Request failed", description: "Guest update rejected." },
    });
  });
});
