import { loadEnvConfig } from "@next/env";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import Guest from "@/models/Guest";
import Expense from "@/models/Expense";
import Vendor from "@/models/Vendor";
import Task from "@/models/Task";
import ShoppingItem from "@/models/ShoppingItem";
import Reminder from "@/models/Reminder";
import EventFunction from "@/models/EventFunction";
import EventChecklistItem from "@/models/EventChecklistItem";
import EventScheduleItem from "@/models/EventScheduleItem";
import { eventAssociationMigrationUpdate } from "@/utils/event-association-migration";

loadEnvConfig(process.cwd());

const associations = [
  [Guest, "eventId"],
  [Expense, "eventId"],
  [Vendor, "eventId"],
  [Task, "relatedEvent"],
  [ShoppingItem, "relatedEvent"],
  [Reminder, "relatedEvent"],
  [EventFunction, "eventId"],
  [EventChecklistItem, "eventId"],
  [EventScheduleItem, "eventId"],
];

try {
  await connectToDatabase();
  for (const [model, legacyField] of associations) {
    let migrated = 0;
    const cursor = model.collection.find({ [legacyField]: { $exists: true, $ne: null } });
    for await (const record of cursor) {
      const update = eventAssociationMigrationUpdate(record, legacyField);
      if (!update) continue;
      const result = await model.collection.updateOne(
        { _id: record._id },
        { $set: { eventIds: update.eventIds }, $unset: update.unset },
      );
      migrated += result.modifiedCount;
    }
    console.log(`[db:migrate-event-associations] ${model.collection.collectionName}: ${migrated} records migrated`);
  }
} catch (error) {
  console.error("[db:migrate-event-associations] migration failed", error?.name || "Error");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
