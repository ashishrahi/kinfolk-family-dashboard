import { z } from "zod";
import { ApiError } from "@/errors/api-error";

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Must be a valid ObjectId");

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.string().min(1).max(40).optional(),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().max(100).optional(),
  familyId: objectIdSchema,
  eventId: objectIdSchema.optional(),
  status: z.string().max(40).optional(),
  category: z.string().max(40).optional(),
  priority: z.string().max(40).optional(),
  assignedTo: objectIdSchema.optional(),
  dateFrom: z.string().max(40).optional(),
  dateTo: z.string().max(40).optional(),
}).strict();

export function parseObjectId(value, label = "id") {
  const parsed = objectIdSchema.safeParse(value);
  if (!parsed.success) throw new ApiError(400, `Invalid ${label}`, "INVALID_ID");
  return parsed.data;
}

export function parseListQuery(searchParams, definition) {
  const raw = Object.fromEntries(searchParams.entries());
  const parsed = listQuerySchema.safeParse(raw);
  if (!parsed.success) throw parsed.error;
  const query = parsed.data;
  const sortBy = query.sortBy || "createdAt";
  if (!definition.sortFields.includes(sortBy)) {
    throw new ApiError(400, "Unsupported sort field", "INVALID_SORT_FIELD");
  }
  for (const [key, value] of Object.entries(query)) {
    if (["status", "category", "priority"].includes(key) && value && definition.filters[key]) {
      if (!definition.filters[key].includes(value)) {
        throw new ApiError(400, `Unsupported ${key} filter`, "INVALID_FILTER");
      }
    }
  }
  for (const key of ["dateFrom", "dateTo"]) {
    if (query[key] && Number.isNaN(Date.parse(query[key]))) {
      throw new ApiError(400, `Invalid ${key}`, "INVALID_DATE");
    }
  }
  if (query.dateFrom && query.dateTo && new Date(query.dateFrom) > new Date(query.dateTo)) {
    throw new ApiError(400, "dateFrom must be before dateTo", "INVALID_DATE_RANGE");
  }
  return { ...query, sortBy };
}

export function paginationOptions({ page, limit, sortBy, sortOrder }) {
  return {
    skip: (page - 1) * limit,
    limit,
    sort: { [sortBy]: sortOrder === "asc" ? 1 : -1, _id: 1 },
  };
}

export function paginationMeta({ page, limit, total }) {
  const totalPages = Math.ceil(total / limit);
  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1 && totalPages > 0,
  };
}
