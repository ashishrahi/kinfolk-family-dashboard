import { eventChildItemRoutes } from "@/modules/resources/resource.routes";

export const runtime = "nodejs";
export const { GET, PATCH, POST, DELETE } = eventChildItemRoutes("checklist");
