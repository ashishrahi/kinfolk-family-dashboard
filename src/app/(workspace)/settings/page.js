"use client";

import { useEffect, useState } from "react";
import { useFamily } from "@/components/layout/family-context";
import { PageHeading } from "@/components/shared/page-heading";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { redirectToLogin } from "@/lib/auth-client";
import { notifyToast } from "@/lib/toast-events";
import { Save } from "lucide-react";
import { familyNameSchema, validateForm } from "@/lib/form-validation";

export default function SettingsPage() {
  const { family, user, loading, error: familyError, refresh } = useFamily();
  const [familyName, setFamilyName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [familyNameError, setFamilyNameError] = useState("");
  const [saved, setSaved] = useState(false);
  const isOwner = family?.role === "OWNER";

  useEffect(() => {
    setFamilyName(family?.name || "");
  }, [family?.id, family?.name]);

  async function saveFamilyName(event) {
    event.preventDefault();
    if (!family || !isOwner || saving) return;
    setSaving(true);
    setSaveError(null);
    setFamilyNameError("");
    setSaved(false);
    const validation = await validateForm(familyNameSchema, { familyName });
    if (Object.keys(validation.errors).length) {
      setFamilyNameError(validation.errors.familyName || "Enter a valid family name.");
      setSaving(false);
      return;
    }
    try {
      const response = await fetch(`/api/families/${encodeURIComponent(family.id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: validation.values.familyName }),
      });
      if (response.status === 401) redirectToLogin();
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Unable to update family settings.");
      await refresh();
      setSaved(true);
      notifyToast("success", "Family settings updated successfully.");
    } catch (requestError) {
      setSaveError(requestError.message || "Unable to update family settings.");
      notifyToast("error", "Unable to update family settings", requestError.message || "Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeading
        eyebrow="Workspace"
        title="Settings"
        description="Manage your family workspace and review your account details."
      />
      {familyError && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm text-destructive" role="alert">
          <span>{familyError}</span>
          <Button type="button" variant="outline" onClick={() => void refresh()}>Retry</Button>
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card id="family">
          <CardHeader>
            <CardTitle>Family workspace</CardTitle>
            <CardDescription>Update the name shown to members of this family.</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? <p role="status" className="text-sm text-muted-foreground">Loading family settings…</p> : family ? (
              isOwner ? (
                <form onSubmit={saveFamilyName} noValidate className="space-y-4">
                  <label htmlFor="family-name" className="block space-y-1.5 text-sm font-medium">
                    Family name
                    <Input
                      id="family-name"
                      value={familyName}
                      onChange={(event) => { setFamilyName(event.target.value); setSaved(false); setFamilyNameError(""); }}
                      minLength={2}
                      maxLength={120}
                      required
                      aria-invalid={Boolean(familyNameError)}
                      aria-describedby={familyNameError ? "family-name-error" : undefined}
                      className={familyNameError ? "border-destructive" : undefined}
                    />
                    {familyNameError && <span id="family-name-error" className="block text-xs font-normal text-destructive">{familyNameError}</span>}
                  </label>
                  {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
                  {saved && <p role="status" className="text-sm text-emerald-700">Family settings saved.</p>}
                  <Button type="submit" disabled={saving || familyName.trim() === family.name}>
                    <Save aria-hidden="true" className="h-4 w-4" />
                    {saving ? "Saving…" : "Save family settings"}
                  </Button>
                </form>
              ) : (
                <div>
                  <p className="text-sm font-medium">{family.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Only a family owner can change these settings.</p>
                </div>
              )
            ) : <p className="text-sm text-muted-foreground">Sign in and select a family to manage its settings.</p>}
          </CardContent>
        </Card>
        <Card id="profile">
          <CardHeader>
            <CardTitle>Profile</CardTitle>
            <CardDescription>Your account details for this workspace.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div><p className="text-xs text-muted-foreground">Name</p><p className="mt-1 font-medium">{user?.name || "Not available"}</p></div>
            <div><p className="text-xs text-muted-foreground">Email</p><p className="mt-1 font-medium">{user?.email || "Not available"}</p></div>
            <div><p className="text-xs text-muted-foreground">Family role</p><p className="mt-1 font-medium">{family?.role === "OWNER" ? "Family admin" : family?.role === "MEMBER" ? "Family member" : "Not available"}</p></div>
            <p className="border-t pt-3 text-xs text-muted-foreground">Profile details are managed by your account and cannot be changed here.</p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
