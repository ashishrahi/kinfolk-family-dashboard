import { itemRoutes } from "@/modules/resources/resource.routes";

export const runtime = "nodejs";
export const { GET, PATCH, POST, DELETE } = itemRoutes("events", "eventId");
