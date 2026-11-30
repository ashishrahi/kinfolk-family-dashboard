import { ApiError } from "@/errors/api-error";

export async function readJsonBody(request, schema) {
  let body;
  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, "Request body must be valid JSON", "INVALID_JSON");
  }
  return schema.parse(body);
}
