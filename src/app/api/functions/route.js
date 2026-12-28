import { apiHandler } from "@/utils/async-handler";
import * as controller from "@/modules/resources/resource.controller";

export const GET = apiHandler((request) => controller.list("functions", request));
