import { apiHandler } from "@/utils/async-handler";
import * as controller from "@/modules/resources/resource.controller";

export function collectionRoutes(name) {
  return {
    GET: apiHandler((request) => controller.list(name, request)),
    POST: apiHandler((request) => controller.create(name, request)),
  };
}

export function itemRoutes(name, idParameter = "id") {
  return {
    GET: apiHandler(async (request, context) => {
      const { [idParameter]: id } = await context.params;
      return controller.get(name, request, id);
    }),
    PATCH: apiHandler(async (request, context) => {
      const { [idParameter]: id } = await context.params;
      return controller.update(name, request, id);
    }),
    POST: apiHandler(async (request, context) => {
      const { [idParameter]: id } = await context.params;
      return controller.restore(name, request, id);
    }),
    DELETE: apiHandler(async (request, context) => {
      const { [idParameter]: id } = await context.params;
      return controller.remove(name, request, id);
    }),
  };
}

export function eventChildCollectionRoutes(name) {
  return {
    GET: apiHandler(async (request, context) => {
      const { eventId } = await context.params;
      return controller.list(name, request, eventId);
    }),
    POST: apiHandler(async (request, context) => {
      const { eventId } = await context.params;
      return controller.create(name, request, eventId);
    }),
  };
}

export function eventChildItemRoutes(name) {
  return {
    GET: apiHandler(async (request, context) => {
      const { eventId, functionId, itemId } = await context.params;
      return controller.get(name, request, functionId || itemId, eventId);
    }),
    PATCH: apiHandler(async (request, context) => {
      const { eventId, functionId, itemId } = await context.params;
      return controller.update(name, request, functionId || itemId, eventId);
    }),
    POST: apiHandler(async (request, context) => {
      const { eventId, functionId, itemId } = await context.params;
      return controller.restore(name, request, functionId || itemId, eventId);
    }),
    DELETE: apiHandler(async (request, context) => {
      const { eventId, functionId, itemId } = await context.params;
      return controller.remove(name, request, functionId || itemId, eventId);
    }),
  };
}
