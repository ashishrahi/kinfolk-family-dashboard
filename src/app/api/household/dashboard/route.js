import { apiHandler } from "@/utils/async-handler";
import { dashboard } from "@/modules/household/household.controller";

export const runtime = "nodejs";
export const GET = apiHandler(dashboard);
