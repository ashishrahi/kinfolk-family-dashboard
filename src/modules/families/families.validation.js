import { z } from "zod";
import { objectIdSchema } from "@/utils/pagination";

export const createFamilySchema = z.object({
  name: z.string().trim().min(2).max(120),
}).strict();

export const updateFamilySchema = createFamilySchema.partial()
  .refine((value) => Object.keys(value).length > 0, "At least one field must be provided");

export const addFamilyMemberSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
}).strict();

export const familyIdSchema = objectIdSchema;
