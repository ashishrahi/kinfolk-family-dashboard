import { redirectToLogin } from "@/lib/auth-client";
import { notifyToast } from "@/lib/toast-events";
import { EVENT_TYPES, VENDOR_CATEGORIES } from "@/config/constants";
import { workspaceConfig } from "@/data/workspaces";

const collectionByWorkspace = {
  members: "family-members",
  events: "events",
  planning: "functions",
  guests: "guests",
  budget: "expenses",
  vendors: "vendors",
  tasks: "tasks",
  shopping: "shopping",
  reminders: "reminders",
  checklist: "checklist",
  schedule: "schedule",
};

const eventWorkspaces = new Set(["planning", "guests", "budget", "vendors", "checklist", "schedule", "tasks", "shopping"]);
const memberWorkspaces = new Set(["tasks", "shopping", "checklist", "reminders"]);

function idOf(record) {
  if (typeof record === "string") return record;
  return String(record?._id || record?.id || record);
}

function eventIdsOf(record) {
  return [...new Set([
    ...(Array.isArray(record.eventIds) ? record.eventIds : []),
    record.eventId,
    record.relatedEvent,
  ].filter(Boolean).map(idOf))];
}

function eventIdsForValues(values) {
  return Array.isArray(values.eventIds)
    ? values.eventIds
    : [values.eventId || values.relatedEvent].filter(Boolean);
}

function labelFromEnum(value = "") {
  return value
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function priorityLabel(value) {
  return value ? `${labelFromEnum(value)} priority` : "Medium priority";
}

function statusLabel(workspace, status, record) {
  if (workspace === "checklist") return record.isCompleted ? "Done" : "To do";
  if (workspace === "reminders" && status === "UPCOMING") {
    const reminderDate = new Date(record.date);
    const localDate = new Date(reminderDate.getFullYear(), reminderDate.getMonth(), reminderDate.getDate());
    const today = new Date();
    const localToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    return localDate < localToday ? "Past" : "Upcoming";
  }
  const statuses = {
    events: { DRAFT: "Draft", PLANNING: "Planning", CONFIRMED: "Confirmed", COMPLETED: "Completed", CANCELLED: "Cancelled" },
    planning: { DRAFT: "Draft", PLANNING: "Planning", CONFIRMED: "Confirmed", COMPLETED: "Completed", CANCELLED: "Cancelled" },
    guests: { PENDING: "Pending", CONFIRMED: "Confirmed", DECLINED: "Declined" },
    budget: { PENDING: "Pending", PARTIAL: "Partial", PAID: "Paid" },
    vendors: { PENDING: "Pending", PARTIAL: "Partial", PAID: "Paid" },
    tasks: { TODO: "To do", IN_PROGRESS: "In progress", COMPLETED: "Done" },
    shopping: { PENDING: "To buy", PURCHASED: "Purchased" },
    reminders: { UPCOMING: "Upcoming", COMPLETED: "Completed" },
  };
  return statuses[workspace]?.[status] || labelFromEnum(status || "PLANNING");
}

function categoryLabel(workspace, value) {
  if (workspace === "tasks" || workspace === "checklist") return priorityLabel(value);
  if (["guests", "budget", "shopping"].includes(workspace)) return value || "Other";
  if (workspace === "events") return EVENT_TYPES.includes(value) ? labelFromEnum(value) : value || "Other";
  if (workspace === "vendors") return VENDOR_CATEGORIES.includes(value) ? labelFromEnum(value) : value || "Other";
  return labelFromEnum(value || "OTHER");
}

function relatedName(id, records) {
  const record = records.find((item) => idOf(item) === String(id));
  return record?.name || record?.title || "";
}

function relatedRecord(id, records) {
  return records.find((item) => idOf(item) === String(id));
}

function normalizeRecord(workspace, record, { events, members }) {
  const memberName = (id) => relatedName(id, members);
  const eventName = (id) => relatedName(id, events);
  const eventRecord = (id) => relatedRecord(id, events);
  const eventIds = eventIdsOf(record);
  const associatedEventNames = eventIds.map(eventName).filter(Boolean);
  const base = { id: idOf(record), raw: record, eventNames: associatedEventNames };

  if (workspace === "members") {
    return { ...base, title: record.name, category: record.relationship, date: record.dateOfBirth, detail: record.email, phone: record.phone };
  }
  if (workspace === "planning") {
    const time = [record.startTime, record.endTime].filter(Boolean).join(" – ");
    return {
      ...base, title: record.name, category: record.venue, date: record.date,
      detail: associatedEventNames.join(" · "), time, description: record.description,
      eventIds,
    };
  }
  if (workspace === "events") {
    return {
      ...base, title: record.title, category: categoryLabel(workspace, record.eventType),
      date: record.startDate, detail: record.location, description: record.description,
      budget: record.budget, status: statusLabel(workspace, record.status, record),
    };
  }
  if (workspace === "guests") {
    const familyMemberId = record.familyMemberId?._id || record.familyMemberId;
    return {
      ...base, title: record.name, category: record.group, date: record.createdAt,
      detail: record.phone, amount: record.numberOfAttendees,
      status: statusLabel(workspace, record.rsvpStatus, record), eventIds,
      familyMemberName: record.familyMemberId?.name || memberName(familyMemberId) || "Not Assigned",
    };
  }
  if (workspace === "budget") {
    return {
      ...base, title: record.title, category: record.category, date: record.date,
      detail: record.paidBy || record.notes, amount: record.amount,
      status: statusLabel(workspace, record.paymentStatus, record), eventIds,
    };
  }
  if (workspace === "vendors") {
    return {
      ...base, title: record.name, category: categoryLabel(workspace, record.category),
      date: record.createdAt, detail: record.phone, amount: record.amount,
      status: statusLabel(workspace, record.paymentStatus, record), eventIds,
    };
  }
  if (workspace === "tasks") {
    return {
      ...base, title: record.title, category: priorityLabel(record.priority), date: record.dueDate,
      detail: [memberName(record.assignedTo), ...associatedEventNames].filter(Boolean).join(" · "),
      status: statusLabel(workspace, record.status, record), description: record.description, eventIds,
    };
  }
  if (workspace === "shopping") {
    return {
      ...base, title: record.name, category: categoryLabel(workspace, record.category),
      date: record.createdAt, detail: [record.quantity, memberName(record.assignedTo), ...associatedEventNames].filter(Boolean).join(" · "),
      amount: record.estimatedPrice, status: statusLabel(workspace, record.status, record),
      shoppingType: labelFromEnum(record.shoppingType || "DAILY"),
      eventIds,
    };
  }
  if (workspace === "reminders") {
    return {
      ...base, title: record.title, category: associatedEventNames.join(" · "),
      date: record.date, detail: [record.time, memberName(record.assignedTo)].filter(Boolean).join(" · "),
      status: statusLabel(workspace, record.status, record), description: record.description, eventIds,
    };
  }
  if (workspace === "checklist") {
    return {
      ...base, title: record.title, category: priorityLabel(record.priority), date: record.dueDate,
      detail: memberName(record.assignedTo), status: statusLabel(workspace, record.isCompleted, record),
      eventIds,
    };
  }
  return {
    ...base, title: record.title, category: record.description,
    date: eventIds.length ? eventRecord(eventIds[0])?.startDate : undefined, time: record.time,
    detail: record.responsiblePerson, eventName: associatedEventNames.join(" · "),
    eventVenue: eventIds.length ? eventRecord(eventIds[0])?.location : undefined,
    status: record.time, eventIds,
  };
}

function queryUrl(path, familyId, query = {}) {
  const params = new URLSearchParams({ familyId, limit: "100", sortBy: "createdAt", sortOrder: "desc" });
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }
  return `${path}?${params}`;
}

export async function apiRequest(path, { method = "GET", body, signal, includeMeta = false } = {}) {
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 15000);
  let unauthorized = false;
  const abortRequest = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener("abort", abortRequest, { once: true });

  try {
    const response = await fetch(path, {
      method,
      credentials: "same-origin",
      signal: controller.signal,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 401) {
      unauthorized = true;
      redirectToLogin();
    }
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.success) {
      const details = result?.errors?.map((item) => item.path ? `${item.path}: ${item.message}` : item.message).join("; ");
      throw new Error([result?.message, details].filter(Boolean).join(" — ") || `Request failed with status ${response.status}.`);
    }
    return includeMeta ? { data: result.data, meta: result.meta } : result.data;
  } catch (error) {
    const requestError = timedOut ? new Error("The request timed out. Please try again.") : error;
    if (requestError.name !== "AbortError") {
      notifyToast("error", unauthorized ? "Session expired" : "Request failed", unauthorized ? "Please sign in again." : requestError.message);
    }
    throw requestError;
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener("abort", abortRequest);
  }
}

function workspaceFilters(workspace, { filter, eventFilter, reminderView }) {
  const params = {};
  if (eventFilter) params.eventId = eventFilter;
  if (workspace === "reminders") {
    params.period = reminderView.toUpperCase();
  } else if (filter && !filter.startsWith("All ")) {
    if (workspace === "guests") params.rsvpStatus = enumValue(filter);
    else if (workspace === "events") params.eventType = enumValue(filter);
    else if (workspace === "members") params.relationship = filter;
    else if (["tasks", "checklist"].includes(workspace)) params.priority = enumValue(filter);
    else if (workspace === "shopping") params.shoppingType = enumValue(filter);
    else if (["vendors"].includes(workspace)) params.category = enumValue(filter);
    else params.category = filter;
  }
  return params;
}

export async function fetchWorkspaceData(workspace, familyId, signal, {
  page = 1,
  limit = 10,
  search = "",
  filter,
  eventFilter = "",
  familyMemberFilter = "",
  inactive = false,
  reminderView = "Upcoming",
  sortBy = "createdAt",
  sortOrder = "desc",
} = {}) {
  const listEvents = eventWorkspaces.has(workspace) || workspace === "reminders";
  const listMembers = memberWorkspaces.has(workspace) || workspace === "guests";
  const [eventResult, memberResult] = await Promise.all([
    listEvents ? apiRequest(queryUrl("/api/events", familyId), { signal }) : Promise.resolve([]),
    listMembers ? apiRequest(queryUrl("/api/family-members", familyId), { signal }) : Promise.resolve([]),
  ]);
  const events = eventResult || [];
  const members = memberResult || [];
  const endpoint = collectionByWorkspace[workspace];
  if (!endpoint) throw new Error(`No API resource is configured for ${workspace}.`);

  const query = {
    page,
    limit,
    search,
    sortBy,
    sortOrder,
    ...(inactive ? { inactive: true } : {}),
    ...workspaceFilters(workspace, { filter, eventFilter, reminderView }),
    ...(workspace === "guests" && familyMemberFilter ? { familyMemberId: familyMemberFilter } : {}),
  };
  const result = await apiRequest(queryUrl(`/api/${endpoint}`, familyId, query), { signal, includeMeta: true });
  return {
    records: result.data.map((record) => normalizeRecord(workspace, record, { events, members })),
    meta: result.meta,
    events: events.map((event) => ({
      id: idOf(event), name: event.title, title: event.title, date: event.startDate,
      location: event.location, budget: event.budget,
    })),
    members: members.map((member) => ({ id: idOf(member), name: member.name })),
  };
}

export async function fetchEventRelatedRecords(familyId, eventId, signal) {
  const queryWithFilter = (filter) => {
    const params = new URLSearchParams({ familyId, limit: "100", sortBy: "createdAt", sortOrder: "desc", ...filter });
    return `?${params}`;
  };
  const [functions, guests, expenses, vendors, checklist, schedule, tasks, reminders, shopping] = await Promise.all([
    apiRequest(`/api/events/${eventId}/functions${queryWithFilter({})}`, { signal }),
    apiRequest(`/api/guests${queryWithFilter({ eventId })}`, { signal }),
    apiRequest(`/api/expenses${queryWithFilter({ eventId })}`, { signal }),
    apiRequest(`/api/vendors${queryWithFilter({ eventId })}`, { signal }),
    apiRequest(`/api/events/${eventId}/checklist${queryWithFilter({})}`, { signal }),
    apiRequest(`/api/events/${eventId}/schedule${queryWithFilter({})}`, { signal }),
    apiRequest(`/api/tasks${queryWithFilter({ eventId })}`, { signal }),
    apiRequest(`/api/reminders${queryWithFilter({ eventId })}`, { signal }),
    apiRequest(`/api/shopping${queryWithFilter({ eventId })}`, { signal }),
  ]);
  return { functions, guests, expenses, vendors, checklist, schedule, tasks, reminders, shopping };
}

export async function fetchDashboardData(familyId, signal) {
  async function fetchAll(path) {
    const firstPage = await apiRequest(queryUrl(path, familyId, { page: 1 }), { signal, includeMeta: true });
    if (firstPage.meta.totalPages <= 1) return firstPage.data;
    const remainingPages = await Promise.all(Array.from(
      { length: firstPage.meta.totalPages - 1 },
      (_, index) => apiRequest(queryUrl(path, familyId, { page: index + 2 }), { signal }),
    ));
    return [...firstPage.data, ...remainingPages.flat()];
  }

  const [eventRecords, memberRecords, taskRecords, reminderRecords, shoppingRecords, expenseRecords] = await Promise.all([
    fetchAll("/api/events"),
    fetchAll("/api/family-members"),
    fetchAll("/api/tasks"),
    fetchAll("/api/reminders"),
    fetchAll("/api/shopping"),
    fetchAll("/api/expenses"),
  ]);
  return {
    events: eventRecords.map((record) => normalizeRecord("events", record, { events: eventRecords, members: memberRecords })),
    members: memberRecords.map((record) => normalizeRecord("members", record, { events: eventRecords, members: memberRecords })),
    tasks: taskRecords.map((record) => normalizeRecord("tasks", record, { events: eventRecords, members: memberRecords })),
    reminders: reminderRecords.map((record) => normalizeRecord("reminders", record, { events: eventRecords, members: memberRecords })),
    shopping: shoppingRecords.map((record) => normalizeRecord("shopping", record, { events: eventRecords, members: memberRecords })),
    expenses: expenseRecords.map((record) => normalizeRecord("budget", record, { events: eventRecords, members: memberRecords })),
  };
}

function enumValue(value, fallback = "OTHER") {
  return String(value || fallback).trim().replace(/\s+priority$/i, "").replace(/[\s-]+/g, "_").toUpperCase();
}

function selectedCategory(values, { enumValues = false, fallback = "Other" } = {}) {
  const value = /^others?$/i.test(values.category || "")
    ? String(values.otherValue || "").trim() || fallback
    : String(values.category || "").trim();
  return enumValues && !/^others?$/i.test(values.category || "") ? enumValue(value) : value;
}

function toPayload(workspace, values) {
  if (workspace === "members") {
    return {
      name: values.title,
      relationship: selectedCategory(values),
      ...(values.date ? { dateOfBirth: values.date } : {}),
      ...(values.detail ? { email: values.detail } : {}),
      ...(values.phone ? { phone: values.phone } : {}),
      ...(values.gender ? { gender: values.gender } : {}),
      ...(values.notes ? { notes: values.notes } : {}),
    };
  }
  if (workspace === "planning") {
    return {
      eventIds: eventIdsForValues(values),
      name: values.title,
      date: values.date,
      startTime: values.startTime || undefined,
      endTime: values.endTime || undefined,
      venue: values.detail || undefined,
      description: values.description || undefined,
    };
  }
  if (workspace === "events") {
    return {
      title: values.title,
      eventType: selectedCategory(values, { enumValues: true }),
      startDate: values.date,
      endDate: values.endDate || undefined,
      location: values.detail || undefined,
      description: values.description || undefined,
      budget: Number(values.budget || 0),
      status: enumValue(values.status, "PLANNING"),
    };
  }
  if (workspace === "guests") {
    return {
      eventIds: eventIdsForValues(values), name: values.title, group: values.category || undefined,
      familyMemberId: values.familyMemberId || null,
      phone: values.detail || undefined, numberOfAttendees: Number(values.amount || 1),
      email: values.email || undefined, notes: values.notes || undefined,
      rsvpStatus: enumValue(values.status, "PENDING"),
    };
  }
  if (workspace === "budget") {
    return {
      eventIds: eventIdsForValues(values), title: values.title, category: selectedCategory(values) || "Other",
      amount: Number(values.amount), date: values.date,
      paymentStatus: enumValue(values.status, "PENDING"),
      paidBy: values.paidBy || undefined, notes: values.notes || undefined,
    };
  }
  if (workspace === "vendors") {
    return {
      eventIds: eventIdsForValues(values), name: values.title, category: selectedCategory(values, { enumValues: true }),
      phone: values.detail || undefined, amount: Number(values.amount || 0),
      email: values.email || undefined, address: values.address || undefined,
      notes: values.notes || undefined, paymentStatus: enumValue(values.status, "PENDING"),
    };
  }
  if (workspace === "tasks") {
    return {
      title: values.title, description: values.description || undefined,
      dueDate: values.date || undefined, priority: enumValue(values.category, "MEDIUM"),
      assignedTo: values.assignedTo || undefined,
      eventIds: eventIdsForValues(values),
      status: enumValue(values.status, "TODO"),
    };
  }
  if (workspace === "shopping") {
    return {
      name: values.title, category: selectedCategory(values, { fallback: "" }) || undefined,
      shoppingType: enumValue(values.shoppingType, "DAILY"),
      estimatedPrice: Number(values.amount || 0), quantity: values.quantity || "1",
      assignedTo: values.assignedTo || undefined,
      eventIds: eventIdsForValues(values),
      actualPrice: values.actualPrice === "" ? undefined : Number(values.actualPrice),
      notes: values.notes || undefined, status: enumValue(values.status, "PENDING"),
    };
  }
  if (workspace === "reminders") {
    return {
      title: values.title, description: values.description || undefined, date: values.date,
      time: values.time, eventIds: eventIdsForValues(values),
      assignedTo: values.assignedTo || undefined,
      status: enumValue(values.status, "UPCOMING"),
    };
  }
  if (workspace === "checklist") {
    return {
      eventIds: eventIdsForValues(values),
      title: values.title, dueDate: values.date || undefined,
      priority: enumValue(values.category, "MEDIUM"),
      assignedTo: values.assignedTo || undefined,
      description: values.description || undefined,
      isCompleted: values.status === "true",
    };
  }
  return {
    eventIds: eventIdsForValues(values),
    title: values.title, time: values.time,
    description: values.description || values.category || undefined,
    responsiblePerson: values.detail || undefined,
  };
}

function recordPath(workspace, familyId, record, events) {
  const endpoint = collectionByWorkspace[workspace];
  const eventId = record.eventIds?.[0] || record.eventId || (workspace === "checklist" || workspace === "schedule" ? events[0]?.id : null);
  const path = eventId && ["planning", "checklist", "schedule"].includes(workspace)
    ? `/api/events/${eventId}/${endpoint}/${record.id}`
    : `/api/${endpoint}/${record.id}`;
  return `${path}?familyId=${encodeURIComponent(familyId)}`;
}

export async function createWorkspaceRecord(workspace, familyId, values, relations = {}) {
  const endpoint = collectionByWorkspace[workspace];
  const eventId = eventIdsForValues(values)[0];
  const path = ["planning", "checklist", "schedule"].includes(workspace)
    ? `/api/events/${eventId}/${endpoint}?familyId=${encodeURIComponent(familyId)}`
    : `/api/${endpoint}?familyId=${encodeURIComponent(familyId)}`;
  const response = await apiRequest(path, { method: "POST", body: toPayload(workspace, values) });
  const context = {
    events: relations.events || [],
    members: relations.members || [],
  };
  return normalizeRecord(workspace, response, context);
}

function dateInput(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

export function workspaceRecordFormValues(workspace, record) {
  const raw = record.raw || {};
  const enumCategory = raw.eventType || (workspace === "vendors" ? raw.category : "")
    || (["tasks", "checklist"].includes(workspace) ? raw.priority : "");
  const category = enumCategory
    ? labelFromEnum(enumCategory) + (["tasks", "checklist"].includes(workspace) ? " priority" : "")
    : raw.relationship || raw.group || raw.category || "";
  const otherAwareWorkspaces = ["members", "events", "budget", "vendors", "shopping"];
  const sourceCategory = workspace === "members" ? raw.relationship
    : workspace === "events" ? raw.eventType
      : ["budget", "vendors", "shopping"].includes(workspace) ? raw.category
        : undefined;
  const categoryField = workspaceConfig[workspace]?.fields.find((field) => field.name === "category");
  const otherOption = categoryField?.options?.find((option) => /^others?$/i.test(option));
  let formCategory = category;
  let otherValue = "";
  if (otherAwareWorkspaces.includes(workspace) && otherOption) {
    const knownEnums = workspace === "events" ? EVENT_TYPES : workspace === "vendors" ? VENDOR_CATEGORIES : [];
    const sourceLabel = knownEnums.includes(sourceCategory) ? labelFromEnum(sourceCategory) : sourceCategory;
    const matchingOption = categoryField.options.find((option) => option.toLowerCase() === String(sourceLabel || "").toLowerCase());
    if (matchingOption && !/^others?$/i.test(matchingOption)) {
      formCategory = matchingOption;
    } else if (sourceCategory) {
      formCategory = otherOption;
      otherValue = sourceCategory;
    } else {
      formCategory = "";
    }
  }
  const common = {
    title: raw.name || raw.title || "",
    category: formCategory,
    otherValue,
    date: dateInput(raw.dateOfBirth || raw.startDate || raw.date || raw.dueDate),
    detail: workspace === "members" ? raw.email || ""
      : workspace === "events" ? raw.location || ""
        : workspace === "planning" ? raw.venue || ""
          : workspace === "schedule" ? raw.responsiblePerson || ""
            : raw.phone || "",
    phone: raw.phone || "",
    amount: String(raw.amount ?? raw.numberOfAttendees ?? raw.estimatedPrice ?? ""),
    actualPrice: String(raw.actualPrice ?? ""),
    budget: String(raw.budget ?? ""),
    eventIds: eventIdsOf(raw),
    familyMemberId: raw.familyMemberId ? idOf(raw.familyMemberId) : "",
    shoppingType: labelFromEnum(raw.shoppingType || "DAILY"),
    assignedTo: raw.assignedTo ? idOf(raw.assignedTo) : "",
    quantity: raw.quantity || "",
    time: raw.time || "",
    startTime: raw.startTime || "",
    endTime: raw.endTime || "",
    endDate: dateInput(raw.endDate),
    description: raw.description || "",
    email: raw.email || "",
    gender: raw.gender || "",
    notes: raw.notes || "",
    status: raw.rsvpStatus || raw.paymentStatus || raw.status || (raw.isCompleted ? "true" : "false"),
    paidBy: raw.paidBy || "",
    address: raw.address || "",
  };
  return common;
}

export async function fetchWorkspaceRecord(workspace, familyId, record, events = [], members = []) {
  const data = await apiRequest(recordPath(workspace, familyId, record), {});
  return normalizeRecord(workspace, data, { events, members });
}

export async function editWorkspaceRecord(workspace, familyId, record, values, events = [], members = []) {
  const updated = await apiRequest(recordPath(workspace, familyId, record), {
    method: "PATCH",
    body: toPayload(workspace, values),
  });
  return normalizeRecord(workspace, updated, { events, members });
}

export async function deleteWorkspaceRecord(workspace, familyId, record) {
  return apiRequest(recordPath(workspace, familyId, record), { method: "DELETE" });
}

export async function restoreWorkspaceRecord(workspace, familyId, record) {
  return apiRequest(recordPath(workspace, familyId, record), { method: "POST" });
}

export async function updateWorkspaceRecord(workspace, familyId, record, events, members) {
  let payload;
  if (workspace === "tasks") {
    payload = { status: record.status === "Done" ? "COMPLETED" : record.status === "In progress" ? "IN_PROGRESS" : "TODO" };
  } else if (workspace === "shopping") {
    payload = { status: record.status === "Purchased" ? "PURCHASED" : "PENDING" };
  } else if (workspace === "reminders") {
    payload = { status: record.status === "Completed" ? "COMPLETED" : "UPCOMING" };
  } else if (workspace === "checklist") {
    payload = { isCompleted: record.status === "Done" };
  } else {
    throw new Error(`Status updates are not supported for ${workspace}.`);
  }
  const updated = await apiRequest(recordPath(workspace, familyId, record, events), { method: "PATCH", body: payload });
  return normalizeRecord(workspace, updated, { events, members });
}
