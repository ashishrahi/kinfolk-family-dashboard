import { eventChildCollectionRoutes } from "@/modules/resources/resource.routes";

export const runtime = "nodejs";
export const { GET, POST } = eventChildCollectionRoutes("functions");
