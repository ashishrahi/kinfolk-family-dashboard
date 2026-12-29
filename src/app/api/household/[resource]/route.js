import { householdCollectionRoutes } from "@/modules/household/household.routes";

export const runtime = "nodejs";
export async function GET(request, context) {
  const { resource } = await context.params;
  return householdCollectionRoutes(resource).GET(request, context);
}
export async function POST(request, context) {
  const { resource } = await context.params;
  return householdCollectionRoutes(resource).POST(request, context);
}
