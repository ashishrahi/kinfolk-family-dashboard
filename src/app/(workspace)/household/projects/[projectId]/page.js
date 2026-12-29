import { HouseholdManagementPage } from "@/components/pages/household-management-page";

export default async function Page({ params }) {
  const { projectId } = await params;
  return <HouseholdManagementPage projectId={projectId} tab="overview" />;
}
