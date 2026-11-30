import { ApiError } from "@/errors/api-error";
import mongoose from "mongoose";
import { paginationOptions } from "@/utils/pagination";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildFilter(definition, familyId, query, parentEventId) {
  const filter = { familyId };
  if (definition.parentEventField && parentEventId) filter[definition.parentEventField] = parentEventId;
  if (definition.eventField && query.eventId) filter[definition.eventField] = query.eventId;
  if (definition.filters) {
    for (const key of Object.keys(definition.filters)) {
      if (query[key] !== undefined) filter[key] = query[key];
    }
  }
  if (definition.relatedEventField && query.relatedEvent) {
    filter[definition.relatedEventField] = query.relatedEvent;
  }
  if (query.search && definition.searchFields.length) {
    const expression = new RegExp(escapeRegex(query.search), "i");
    filter.$or = definition.searchFields.map((field) => ({ [field]: expression }));
  }
  if (definition.dateField && (query.dateFrom || query.dateTo)) {
    const dateFilter = filter[definition.dateField] || {};
    if (query.dateFrom) {
      dateFilter.$gte = new Date(query.dateFrom);
      if (/^\d{4}-\d{2}-\d{2}$/.test(query.dateFrom)) dateFilter.$gte.setUTCHours(0, 0, 0, 0);
    }
    if (query.dateTo) {
      dateFilter.$lte = new Date(query.dateTo);
      if (/^\d{4}-\d{2}-\d{2}$/.test(query.dateTo)) dateFilter.$lte.setUTCHours(23, 59, 59, 999);
    }
    filter[definition.dateField] = dateFilter;
  }
  if (definition.reminderPeriod && query.period) {
    if (query.period === "COMPLETED") {
      filter.status = "COMPLETED";
    } else {
      filter.status = "UPCOMING";
      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);
      const periodFilter = query.period === "PAST" ? { $lt: today } : { $gte: today };
      filter.date = { ...(filter.date || {}), ...periodFilter };
    }
  }
  return filter;
}

export async function listDocuments(definition, familyId, query, parentEventId) {
  const filter = buildFilter(definition, familyId, query, parentEventId);
  const { skip, limit, sort } = paginationOptions(query);
  const [data, total] = await Promise.all([
    definition.model.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    definition.model.countDocuments(filter),
  ]);
  return { data, total };
}

export async function findDocument(definition, familyId, id, parentEventId) {
  const filter = { _id: id, familyId };
  if (definition.parentEventField && parentEventId) filter[definition.parentEventField] = parentEventId;
  return definition.model.findOne(filter).lean();
}

export async function insertDocument(definition, values) {
  const [document] = await definition.model.create([values]);
  return document.toObject();
}

export function updateDocument(definition, familyId, id, values, parentEventId) {
  const filter = { _id: id, familyId };
  if (definition.parentEventField && parentEventId) filter[definition.parentEventField] = parentEventId;
  return definition.model.findOneAndUpdate(filter, { $set: values }, {
    new: true,
    runValidators: true,
    strict: "throw",
  }).lean();
}

export function deleteDocument(definition, familyId, id, parentEventId) {
  const filter = { _id: id, familyId };
  if (definition.parentEventField && parentEventId) filter[definition.parentEventField] = parentEventId;
  return definition.model.findOneAndDelete(filter).lean();
}

export async function sumEventExpenses(Expense, familyId, eventId) {
  return Expense.aggregate([
    { $match: { familyId: new mongoose.Types.ObjectId(familyId), eventId: new mongoose.Types.ObjectId(eventId) } },
    { $group: { _id: "$category", total: { $sum: "$amount" }, count: { $sum: 1 } } },
    { $sort: { total: -1, _id: 1 } },
  ]);
}

export function ensureFound(document, resourceLabel) {
  if (!document) throw new ApiError(404, `${resourceLabel} not found`, "NOT_FOUND");
  return document;
}
