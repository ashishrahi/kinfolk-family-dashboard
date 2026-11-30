import * as controller from "@/modules/families/families.controller";
import { apiHandler } from "@/utils/async-handler";

export const runtime = "nodejs";
export const GET = apiHandler((request) => controller.list(request));
export const POST = apiHandler((request) => controller.create(request));
