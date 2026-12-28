import { cookies } from "next/headers";
import { WorkspaceSessionGuard } from "@/components/layout/workspace-session-guard";
import { AppShell } from "@/components/layout/app-shell";
import { requireWorkspaceAuthentication } from "@/middleware/require-workspace-authentication";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({ children }) {
  await requireWorkspaceAuthentication(await cookies());
  return <WorkspaceSessionGuard><AppShell>{children}</AppShell></WorkspaceSessionGuard>;
}
