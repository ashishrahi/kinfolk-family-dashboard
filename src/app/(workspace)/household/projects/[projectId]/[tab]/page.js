import { notFound } from "next/navigation";
import { HouseholdManagementPage } from "@/components/pages/household-management-page";

const tabs = new Set(["workers", "attendance", "materials", "expenses", "payments", "activity"]);

export default async function Page({ params }) {
  const { projectId, tab } = await params;
  if (!tabs.has(tab)) notFound();
  return <HouseholdManagementPage projectId={projectId} tab={tab} />;
}
