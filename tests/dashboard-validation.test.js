import { afterEach, describe, expect, it, vi } from "vitest";
import { workspaceConfig } from "@/data/workspaces";
import {
  authSchemas, batchAttendanceSchema, buildFormSchema, familyNameSchema, isValidDateInput,
} from "@/lib/form-validation";
import { formatLocalDashboardDate, greetingForHour } from "@/lib/dashboard-time";
import { fieldsFor } from "@/components/pages/household-management-page";
import { getCurrentWeather } from "@/modules/weather/weather.service";
import { householdSchemas } from "@/modules/household/household.validation";

const eventId = "64a000000000000000000001";
const staffId = "64a000000000000000000002";
const materialId = "64a000000000000000000003";
const householdContext = {
  projectId: "",
  projects: [{ id: eventId, name: "House repair" }],
  staff: [{ id: staffId, name: "Alex Worker", skill: "Painting" }],
  materials: [{ id: materialId, name: "Paint", unit: "Litre" }],
};

function validValues(fields) {
  return Object.fromEntries(fields.map((field) => {
    if (field.type === "hidden") return [field.name, field.value];
    if (field.type === "checkbox") return [field.name, false];
    if (field.type === "multi-select") return [field.name, field.required ? [eventId] : []];
    if (field.type === "date") return [field.name, "2026-12-29"];
    if (field.type === "time") return [field.name, field.name === "endTime" || field.name === "departureTime" ? "10:00" : "09:00"];
    if (field.type === "number") return [field.name, String(field.min ?? 0)];
    if (field.type === "select") {
      const option = field.options?.[0];
      return [field.name, Array.isArray(option) ? option[0] : option || ""];
    }
    if (field.type === "tel") return [field.name, field.required ? "+1 555 123 4567" : ""];
    return [field.name, field.required ? "Valid detail" : ""];
  }));
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("dashboard local time", () => {
  it.each([
    [4, "Good night"], [5, "Good morning"], [11, "Good morning"],
    [12, "Good afternoon"], [16, "Good afternoon"], [17, "Good evening"],
    [20, "Good evening"], [21, "Good night"], [23, "Good night"],
  ])("returns %s hour greeting", (hour, expected) => {
    expect(greetingForHour(hour)).toBe(expected);
  });

  it("uses the browser runtime's local date and rejects invalid hours", () => {
    const localDate = new Date(2026, 11, 29, 8);
    expect(formatLocalDashboardDate(localDate)).toContain("2026");
    expect(formatLocalDashboardDate(localDate)).toContain("29");
    expect(() => greetingForHour(24)).toThrow(RangeError);
    expect(isValidDateInput("2026-02-29")).toBe(false);
    expect(isValidDateInput("2026-12-29")).toBe(true);
  });
});

describe("Yup frontend form schemas", () => {
  it("builds and validates the field schema for every shared CRUD form", async () => {
    for (const [workspace, config] of Object.entries(workspaceConfig)) {
      const schema = buildFormSchema(config.fields, { workspace });
      await expect(schema.validate(validValues(config.fields))).resolves.toBeTruthy();
      await expect(schema.validate({})).rejects.toThrow();
    }
  });

  it("checks required, optional, email, phone, dates, currency, enum and conditional fields", async () => {
    const config = workspaceConfig.budget;
    const schema = buildFormSchema(config.fields);
    const values = {
      ...validValues(config.fields),
      title: "Venue deposit",
      eventIds: [eventId],
      category: "Venue",
      amount: "12.34",
      date: "2026-12-29",
      email: "",
    };
    await expect(schema.validate(values)).resolves.toBeTruthy();
    await expect(schema.validate({ ...values, amount: "12.345" })).rejects.toThrow(/two decimal places/);
    await expect(schema.validate({ ...values, title: "" })).rejects.toThrow(/required/);

    const memberSchema = buildFormSchema(workspaceConfig.members.fields);
    await expect(memberSchema.validate({
      ...validValues(workspaceConfig.members.fields),
      detail: "not-an-email",
    })).rejects.toThrow(/valid email/);
    await expect(memberSchema.validate({
      ...validValues(workspaceConfig.members.fields),
      phone: "12",
    })).rejects.toThrow(/valid phone/);
    await expect(memberSchema.validate({
      ...validValues(workspaceConfig.members.fields),
      category: "Other",
    })).rejects.toThrow(/Specify relationship is required/);

    const eventSchema = buildFormSchema(workspaceConfig.events.fields);
    await expect(eventSchema.validate({
      ...validValues(workspaceConfig.events.fields),
      date: "2026-12-30",
      endDate: "2026-12-29",
    })).rejects.toThrow(/on or after/);
  });

  it("builds Yup schemas for all household CRUD resources", async () => {
    for (const resource of ["projects", "staff", "assignments", "attendance", "materials", "purchases", "expenses", "payments", "activity"]) {
      const fields = fieldsFor(resource, householdContext);
      const schema = buildFormSchema(fields, { workspace: resource });
      await expect(schema.validate(validValues(fields))).resolves.toBeTruthy();
      await expect(schema.validate({})).rejects.toThrow();
    }

    const attendanceFields = fieldsFor("attendance", householdContext);
    const attendanceSchema = buildFormSchema(attendanceFields, { workspace: "attendance" });
    await expect(attendanceSchema.validate({
      ...validValues(attendanceFields),
      arrivalTime: "17:00",
      departureTime: "08:00",
    })).rejects.toThrow(/after arrival time/);
  });

  it("validates authentication, settings and batch-attendance fields with Yup", async () => {
    const login = { email: "person@example.com", password: "existing-password" };
    await expect(authSchemas.login.validate(login)).resolves.toMatchObject(login);
    await expect(authSchemas.login.validate({ ...login, email: "invalid" })).rejects.toThrow(/valid email/);
    await expect(authSchemas.register.validate({
      name: "Riya Sharma",
      familyName: "",
      email: "riya@example.com",
      password: "a-unique-test-password",
    })).resolves.toBeTruthy();
    await expect(authSchemas.register.validate({
      name: "Riya Sharma",
      familyName: "X",
      email: "riya@example.com",
      password: "a-unique-test-password",
    })).rejects.toThrow(/at least 2 characters/);
    await expect(familyNameSchema.validate({ familyName: "  Rao Family  " })).resolves.toMatchObject({ familyName: "Rao Family" });
    await expect(familyNameSchema.validate({ familyName: " " })).rejects.toThrow(/at least 2 characters/);
    await expect(batchAttendanceSchema.validate({
      projectId: eventId,
      date: "2026-12-29",
      statuses: { [staffId]: "PRESENT" },
    })).resolves.toBeTruthy();
    await expect(batchAttendanceSchema.validate({
      projectId: eventId,
      date: "2026-02-29",
      statuses: { [staffId]: "INVALID" },
    })).rejects.toThrow();
  });

  it("keeps backend date-range validation on partial household project updates", () => {
    expect(householdSchemas.projects.update.safeParse({
      startDate: "2026-03-10",
      actualCompletionDate: "2026-03-01",
    }).success).toBe(false);
  });
});

describe("server weather provider", () => {
  it("reports an unconfigured location without inventing weather", async () => {
    vi.stubEnv("WEATHER_LATITUDE", "");
    vi.stubEnv("WEATHER_LONGITUDE", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(getCurrentWeather()).resolves.toEqual({
      status: "unavailable",
      reason: "location_not_configured",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns Celsius and provider conditions using cached server fetches", async () => {
    vi.stubEnv("WEATHER_LATITUDE", "51.5");
    vi.stubEnv("WEATHER_LONGITUDE", "-0.12");
    vi.stubEnv("WEATHER_LOCATION", "London");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ current: { temperature_2m: 14.6, weather_code: 3 } }),
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(getCurrentWeather()).resolves.toEqual({
      status: "available",
      location: "London",
      condition: "Overcast",
      temperatureC: 15,
    });
    expect(fetchMock.mock.calls[0][1].next).toEqual({ revalidate: 900 });
  });

  it("reports provider failure rather than returning fabricated weather", async () => {
    vi.stubEnv("WEATHER_LATITUDE", "51.5");
    vi.stubEnv("WEATHER_LONGITUDE", "-0.12");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    await expect(getCurrentWeather()).rejects.toMatchObject({ code: "WEATHER_PROVIDER_UNAVAILABLE" });
  });

  it("rejects incomplete or out-of-range weather coordinates", async () => {
    vi.stubEnv("WEATHER_LATITUDE", "51.5");
    vi.stubEnv("WEATHER_LONGITUDE", "");
    await expect(getCurrentWeather()).rejects.toMatchObject({ code: "WEATHER_LOCATION_INVALID" });
    vi.stubEnv("WEATHER_LONGITUDE", "181");
    await expect(getCurrentWeather()).rejects.toMatchObject({ code: "WEATHER_LOCATION_INVALID" });
  });
});
