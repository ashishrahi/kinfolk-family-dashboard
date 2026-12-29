import { apiHandler } from "@/utils/async-handler";
import * as controller from "@/modules/household/household.controller";

export function householdCollectionRoutes(name) {
  return {
    GET: apiHandler((request) => controller.listResource(name, request)),
    POST: apiHandler((request) => controller.createResource(name, request)),
  };
}

export function householdItemRoutes(name) {
  return {
    GET: apiHandler(async (request, context) => {
      const { id } = await context.params;
      return controller.getResource(name, request, id);
    }),
    PATCH: apiHandler(async (request, context) => {
      const { id } = await context.params;
      return controller.updateResource(name, request, id);
    }),
    POST: apiHandler(async (request, context) => {
      const { id } = await context.params;
      return controller.restoreResource(name, request, id);
    }),
    DELETE: apiHandler(async (request, context) => {
      const { id } = await context.params;
      return controller.removeResource(name, request, id);
    }),
  };
}
