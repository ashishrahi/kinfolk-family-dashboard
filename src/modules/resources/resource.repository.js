import { ApiError } from "@/errors/api-error";
import mongoose from "mongoose";
import FamilyMember from "@/models/FamilyMember";
import { paginationOptions } from "@/utils/pagination";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function eventAssociationFilter(definition, eventId) {
  return {
    $or: [
      { [definition.eventField]: eventId },
      ...(definition.legacyEventField ? [{
        $and: [
          { [definition.legacyEventField]: eventId },
          {
            $or: [
              { [definition.eventField]: { $exists: false } },
              { [definition.eventField]: { $size: 0 } },
            ],
          },
        ],
      }] : []),
    ],
  };
}

function buildFilter(definition, familyId, query, parentEventId, searchAssociationIds = []) {
  const filter = { familyId, isActive: query.inactive ? false : { $ne: false } };
  const andFilters = [];
  const addEventFilter = (eventId) => andFilters.push(eventAssociationFilter(definition, eventId));
  if (definition.parentEventField && parentEventId) addEventFilter(parentEventId);
  if (definition.eventField && (query.eventId || query.relatedEvent)) addEventFilter(query.eventId || query.relatedEvent);
  if (definition.filters) {
    for (const key of Object.keys(definition.filters)) {
      if (key === "eventId" && definition.eventField) continue;
      if (query[key] !== undefined) {
        filter[key] = key === definition.familyMemberField && query[key] === "unassigned"
          ? null
          : query[key];
      }
    }
  }
  if (query.search && definition.searchFields.length) {
    const expression = new RegExp(escapeRegex(query.search), "i");
    const searchConditions = definition.searchFields.map((field) => ({ [field]: expression }));
    if (searchAssociationIds.length) {
      searchConditions.push({ [definition.searchAssociation.field]: { $in: searchAssociationIds } });
    }
    andFilters.push({ $or: searchConditions });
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
  if (andFilters.length === 1) Object.assign(filter, andFilters[0]);
  if (andFilters.length > 1) filter.$and = andFilters;
  return filter;
}

export async function listDocuments(definition, familyId, query, parentEventId) {
  let searchAssociationIds = [];
  if (query.search && definition.searchAssociation) {
    const expression = new RegExp(escapeRegex(query.search), "i");
    const related = await definition.searchAssociation.model.find({
      familyId,
      isActive: query.inactive ? false : { $ne: false },
      [definition.searchAssociation.searchFields[0]]: expression,
    }).select("_id").lean();
    searchAssociationIds = related.map((item) => item._id);
  }
  const filter = buildFilter(definition, familyId, query, parentEventId, searchAssociationIds);
  const { skip, limit, sort } = paginationOptions(query);
  let dataQuery = definition.model.find(filter);
  const countQuery = definition.model.countDocuments(filter);
  if (definition.familyMemberField) {
    dataQuery = dataQuery.populate({
      path: definition.familyMemberField, select: "name", match: { familyId },
    });
  }
  dataQuery.setOptions?.({ strictQuery: false });
  countQuery.setOptions?.({ strictQuery: false });
  const [data, total] = await Promise.all([
    dataQuery.sort(sort).skip(skip).limit(limit).lean(),
    countQuery,
  ]);
  if (!definition.statusCounts) return { data, total };

  const { field, values } = definition.statusCounts;
  const counts = await Promise.all(values.map(async (status) => {
    if (query[field] && query[field] !== status) return [status, 0];
    const statusQuery = definition.model.countDocuments({ ...filter, [field]: status });
    statusQuery.setOptions?.({ strictQuery: false });
    return [status, await statusQuery];
  }));
  return {
    data,
    total,
    summary: { total, byStatus: Object.fromEntries(counts) },
  };
}

export async function findDocument(definition, familyId, id, parentEventId) {
  const filter = { _id: id, familyId };
  filter.isActive = { $ne: false };
  if (definition.parentEventField && parentEventId) {
    filter.$or = eventAssociationFilter({
      eventField: definition.parentEventField,
      legacyEventField: definition.legacyEventField,
    }, parentEventId).$or;
  }
  let query = definition.model.findOne(filter);
  if (definition.familyMemberField) {
    query = query.populate({
      path: definition.familyMemberField, select: "name", match: { familyId },
    });
  }
  return query.setOptions({ strictQuery: false }).lean();
}

export async function insertDocument(definition, values) {
  const [document] = await definition.model.create([values]);
  if (definition.familyMemberField) {
    await document.populate({
      path: definition.familyMemberField, select: "name", match: { familyId: values.familyId },
    });
  }
  return document.toObject();
}

export function updateDocument(definition, familyId, id, values, parentEventId) {
  const filter = { _id: id, familyId, isActive: { $ne: false } };
  if (definition.parentEventField && parentEventId) {
    filter.$or = eventAssociationFilter({
      eventField: definition.parentEventField,
      legacyEventField: definition.legacyEventField,
    }, parentEventId).$or;
  }
  let query = definition.model.findOneAndUpdate(filter, { $set: values }, {
    new: true,
    runValidators: true,
    strict: "throw",
    strictQuery: false,
  });
  if (definition.familyMemberField) {
    query = query.populate({
      path: definition.familyMemberField, select: "name", match: { familyId },
    });
  }
  return query.lean();
}

export function deactivateDocument(definition, familyId, id, userId, parentEventId) {
  const filter = { _id: id, familyId };
  if (definition.parentEventField && parentEventId) {
    filter.$or = eventAssociationFilter({
      eventField: definition.parentEventField,
      legacyEventField: definition.legacyEventField,
    }, parentEventId).$or;
  }
  return definition.model.findOneAndUpdate(
    { ...filter, isActive: { $ne: false } },
    { $set: { isActive: false, deactivatedAt: new Date(), deactivatedBy: userId } },
    { new: true, runValidators: true, strictQuery: false },
  ).lean().then(async (document) => {
    if (document) return document;
    return definition.model.findOne({ ...filter, isActive: false }).setOptions({ strictQuery: false }).lean();
  });
}

export function restoreDocument(definition, familyId, id, parentEventId) {
  const filter = { _id: id, familyId };
  if (definition.parentEventField && parentEventId) {
    filter.$or = eventAssociationFilter({
      eventField: definition.parentEventField,
      legacyEventField: definition.legacyEventField,
    }, parentEventId).$or;
  }
  return definition.model.findOneAndUpdate(filter, {
    $set: { isActive: true, deactivatedAt: null, deactivatedBy: null },
  }, {
    new: true,
    runValidators: true,
    strictQuery: false,
  }).lean();
}

export function isInactiveFamilyMember(familyId, memberId) {
  return FamilyMember.exists({ _id: memberId, familyId, isActive: false });
}

export async function sumEventExpenses(Expense, familyId, eventId) {
  return Expense.aggregate([
    {
      $match: {
        familyId: new mongoose.Types.ObjectId(familyId),
        isActive: { $ne: false },
        $or: [
          { eventIds: new mongoose.Types.ObjectId(eventId) },
          {
            $and: [
              { eventId: new mongoose.Types.ObjectId(eventId) },
              { eventIds: { $exists: false } },
            ],
          },
        ],
      },
    },
    { $group: { _id: "$category", total: { $sum: "$amount" }, count: { $sum: 1 } } },
    { $sort: { total: -1, _id: 1 } },
  ]);
}

export function ensureFound(document, resourceLabel) {
  if (!document) throw new ApiError(404, `${resourceLabel} not found`, "NOT_FOUND");
  return document;
}
