import { collectionRoutes } from "@/modules/resources/resource.routes";

export const runtime = "nodejs";
export const { GET, POST } = collectionRoutes("familyMembers");
