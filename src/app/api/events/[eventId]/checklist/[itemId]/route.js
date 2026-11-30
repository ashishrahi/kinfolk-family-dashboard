import { eventChildItemRoutes } from "@/modules/resources/resource.routes";

export const runtime = "nodejs";
export const { GET, PATCH, DELETE } = eventChildItemRoutes("checklist");
