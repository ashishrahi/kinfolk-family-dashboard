import { PageHeading } from "@/components/shared/page-heading";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function SettingsPage() {
  return (
    <>
      <PageHeading
        eyebrow="Workspace"
        title="Settings"
        description="Manage preferences for your family workspace."
      />
      <Card>
        <CardHeader>
          <CardTitle>Family and profile settings</CardTitle>
          <CardDescription>
            Settings controls are not available yet. Your family data and account remain unchanged.
          </CardDescription>
        </CardHeader>
      </Card>
    </>
  );
}
