import { loadEnvConfig } from "@next/env";
import mongoose from "mongoose";
import User from "@/models/User";
import Family from "@/models/Family";
import FamilyMembership from "@/models/FamilyMembership";
import FamilyMember from "@/models/FamilyMember";
import Event from "@/models/Event";
import Guest from "@/models/Guest";
import Expense from "@/models/Expense";
import Vendor from "@/models/Vendor";
import Task from "@/models/Task";
import ShoppingItem from "@/models/ShoppingItem";
import Reminder from "@/models/Reminder";
import EventFunction from "@/models/EventFunction";
import EventChecklistItem from "@/models/EventChecklistItem";
import EventScheduleItem from "@/models/EventScheduleItem";
import AuthSession from "@/models/AuthSession";
import HouseholdProject from "@/models/HouseholdProject";
import HouseholdStaff from "@/models/HouseholdStaff";
import ProjectWorker from "@/models/ProjectWorker";
import ProjectAttendance from "@/models/ProjectAttendance";
import HouseholdMaterial from "@/models/HouseholdMaterial";
import ProjectMaterial from "@/models/ProjectMaterial";
import HouseholdExpense from "@/models/HouseholdExpense";
import StaffPayment from "@/models/StaffPayment";
import ProjectActivity from "@/models/ProjectActivity";
import { connectToDatabase } from "@/lib/mongodb";

loadEnvConfig(process.cwd());

const models = [
  User, Family, FamilyMembership, FamilyMember, Event, Guest, Expense, Vendor,
  Task, ShoppingItem, Reminder, EventFunction, EventChecklistItem, EventScheduleItem, AuthSession,
  HouseholdProject, HouseholdStaff, ProjectWorker, ProjectAttendance, HouseholdMaterial,
  ProjectMaterial, HouseholdExpense, StaffPayment, ProjectActivity,
];

try {
  await connectToDatabase();
  for (const model of models) await model.createIndexes();
  console.log(`[db:indexes] ensured indexes for ${models.length} models`);
} catch (error) {
  console.error("[db:indexes] index provisioning failed", error?.name || "Error");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
