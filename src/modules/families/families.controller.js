import { ApiError } from "@/errors/api-error";
import { authenticate } from "@/middleware/authenticate";
import { assertSameOrigin } from "@/middleware/origin";
import { readJsonBody } from "@/middleware/validate-request";
import * as familiesService from "@/modules/families/families.service";
import {
  addFamilyMemberSchema, createFamilySchema, familyIdSchema, updateFamilySchema,
} from "@/modules/families/families.validation";
import { successResponse } from "@/utils/api-response";

function validateFamilyId(value) {
  const result = familyIdSchema.safeParse(value);
  if (!result.success) throw new ApiError(400, "Invalid familyId", "INVALID_ID");
  return result.data;
}

export async function list(request) {
  const user = await authenticate(request);
  return successResponse(await familiesService.list(user.id), "Families fetched successfully");
}

export async function create(request) {
  assertSameOrigin(request);
  const user = await authenticate(request);
  const values = await readJsonBody(request, createFamilySchema);
  return successResponse(await familiesService.create(user.id, values), "Family created successfully", { status: 201 });
}

export async function get(request, familyId) {
  const user = await authenticate(request);
  return successResponse(await familiesService.get(user.id, validateFamilyId(familyId)), "Family fetched successfully");
}

export async function update(request, familyId) {
  assertSameOrigin(request);
  const user = await authenticate(request);
  const values = await readJsonBody(request, updateFamilySchema);
  return successResponse(await familiesService.update(user.id, validateFamilyId(familyId), values), "Family updated successfully");
}

export async function listMembers(request, familyId) {
  const user = await authenticate(request);
  return successResponse(await familiesService.listMembers(user.id, validateFamilyId(familyId)), "Family memberships fetched successfully");
}

export async function addMember(request, familyId) {
  assertSameOrigin(request);
  const user = await authenticate(request);
  const values = await readJsonBody(request, addFamilyMemberSchema);
  return successResponse(await familiesService.addMember(user.id, validateFamilyId(familyId), values.email), "Family member added successfully", { status: 201 });
}

export async function removeMember(request, familyId, userId) {
  assertSameOrigin(request);
  const user = await authenticate(request);
  const result = await familiesService.removeMember(user.id, validateFamilyId(familyId), userId);
  return successResponse(result, "Family member removed successfully");
}

export async function restoreMember(request, familyId, userId) {
  assertSameOrigin(request);
  const user = await authenticate(request);
  const result = await familiesService.restoreMember(user.id, validateFamilyId(familyId), userId);
  return successResponse(result, "Family member restored successfully");
}
