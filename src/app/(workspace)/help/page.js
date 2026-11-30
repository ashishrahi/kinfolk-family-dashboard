import { PageHeading } from "@/components/shared/page-heading";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function HelpPage() {
  return (
    <>
      <PageHeading
        eyebrow="Workspace"
        title="Help & support"
        description="Find guidance for using your family workspace."
      />
      <Card>
        <CardHeader>
          <CardTitle>Need help with your family workspace?</CardTitle>
          <CardDescription>
            For help with account access or family membership, contact your family administrator.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Visit the relevant section from the sidebar to manage family members, events, tasks, shopping, or reminders.
        </CardContent>
      </Card>
    </>
  );
}
