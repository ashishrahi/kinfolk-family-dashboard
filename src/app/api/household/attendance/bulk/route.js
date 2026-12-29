import { apiHandler } from "@/utils/async-handler";
import { addAttendanceBatch } from "@/modules/household/household.controller";

export const runtime = "nodejs";
export const POST = apiHandler(addAttendanceBatch);
