import * as authController from "@/modules/auth/auth.controller";
import { apiHandler } from "@/utils/async-handler";

export const runtime = "nodejs";
export const GET = apiHandler((request) => authController.me(request));
