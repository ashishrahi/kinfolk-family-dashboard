import Link from "next/link";
import { PageHeading } from "@/components/shared/page-heading";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const helpLinks = [
  ["/family-members", "Family members", "Add, update, and organize family profiles."],
  ["/events", "Family events", "Create events and manage their plans, guests, budgets, vendors, checklist, and schedule."],
  ["/tasks", "Tasks", "Assign work, update progress, and keep family tasks moving."],
  ["/shopping", "Shopping list", "Organize shopping by type and track purchased items."],
  ["/reminders", "Reminders", "Review upcoming, past, and completed reminders."],
  ["/settings", "Settings", "Update the family workspace name or review account details."],
];

export default function HelpPage() {
  return (
    <>
      <PageHeading
        eyebrow="Workspace"
        title="Help & support"
        description="Find the right place to manage your family workspace."
      />
      <Card className="mb-5">
        <CardHeader>
          <CardTitle>Need help with your family workspace?</CardTitle>
          <CardDescription>
            For sign-in or family membership issues, contact your family administrator. You can also open a section below to manage it directly.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {helpLinks.map(([href, title, description]) => (
            <Link key={href} href={href} className="rounded-lg border p-4 transition hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="block text-sm font-medium">{title}</span>
              <span className="mt-1 block text-xs leading-5 text-muted-foreground">{description}</span>
            </Link>
          ))}
        </CardContent>
      </Card>
      <div className="flex flex-wrap gap-3">
        <Button asChild variant="outline"><Link href="/dashboard">Back to dashboard</Link></Button>
        <Button asChild><Link href="/login">Sign in or switch account</Link></Button>
      </div>
    </>
  );
}
