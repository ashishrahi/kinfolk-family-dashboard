"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, Heart, LogIn, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { notifyToast } from "@/lib/toast-events";
import { authSchemas, validateForm } from "@/lib/form-validation";

function PasswordField({ registering, id, error }) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <Input
        id={id}
        name="password"
        type={visible ? "text" : "password"}
        autoComplete={registering ? "new-password" : "current-password"}
        minLength={registering ? 12 : 1}
        maxLength={128}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={error ? "border-destructive pr-11" : "pr-11"}
        required
      />
      <button
        type="button"
        aria-label={visible ? "Hide password" : "Show password"}
        title={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        onClick={() => setVisible((current) => !current)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {visible ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
      </button>
    </div>
  );
}

export function AuthPage() {
  const router = useRouter();
  const [registering, setRegistering] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  async function submit(event) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setFieldErrors({});
    const formData = new FormData(event.currentTarget);
    const rawPayload = Object.fromEntries(formData.entries());
    const validation = await validateForm(authSchemas[registering ? "register" : "login"], rawPayload);
    if (Object.keys(validation.errors).length) {
      setFieldErrors(validation.errors);
      setPending(false);
      return;
    }
    const payload = validation.values;
    try {
      const response = await fetch(registering ? "/api/auth/register" : "/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Authentication failed.");
      notifyToast("success", registering ? "Account created successfully." : "Signed in successfully.");
      router.replace("/dashboard");
      router.refresh();
    } catch (requestError) {
      setError(requestError.message || "Authentication failed.");
      notifyToast("error", registering ? "Account creation failed" : "Sign in failed", requestError.message || "Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-10">
      <Card className="w-full max-w-md">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary"><Heart className="h-5 w-5" /></div>
          <CardTitle className="text-2xl tracking-tight">Welcome to kinfolk.</CardTitle>
          <CardDescription>{registering ? "Create your account and family workspace." : "Sign in to your family workspace."}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} noValidate className="space-y-4">
            {registering && (
              <>
                <label htmlFor="auth-name" className="block space-y-1.5 text-sm font-medium">
                  Your name
                  <Input id="auth-name" name="name" autoComplete="name" minLength={2} maxLength={100} required aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? "auth-name-error" : undefined} />
                  {fieldErrors.name && <span id="auth-name-error" className="block text-xs font-normal text-destructive">{fieldErrors.name}</span>}
                </label>
                <label htmlFor="auth-family-name" className="block space-y-1.5 text-sm font-medium">
                  Family name <span className="font-normal text-muted-foreground">(optional)</span>
                  <Input id="auth-family-name" name="familyName" autoComplete="organization" minLength={2} maxLength={120} aria-invalid={Boolean(fieldErrors.familyName)} aria-describedby={fieldErrors.familyName ? "auth-family-name-error" : undefined} />
                  {fieldErrors.familyName && <span id="auth-family-name-error" className="block text-xs font-normal text-destructive">{fieldErrors.familyName}</span>}
                </label>
              </>
            )}
            <label htmlFor="auth-email" className="block space-y-1.5 text-sm font-medium">
              Email address
              <Input id="auth-email" name="email" type="email" autoComplete="email" maxLength={254} required aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? "auth-email-error" : undefined} />
              {fieldErrors.email && <span id="auth-email-error" className="block text-xs font-normal text-destructive">{fieldErrors.email}</span>}
            </label>
            <div className="space-y-1.5">
              <label htmlFor="password" className="block text-sm font-medium">Password</label>
              <PasswordField id="password" registering={registering} error={fieldErrors.password} />
              {fieldErrors.password && <span id="password-error" className="block text-xs text-destructive">{fieldErrors.password}</span>}
              {registering && !fieldErrors.password && <span className="block text-xs font-normal text-muted-foreground">Use at least 12 characters.</span>}
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button className="w-full" type="submit" disabled={pending}>
              {registering ? <UserPlus aria-hidden="true" className="h-4 w-4" /> : <LogIn aria-hidden="true" className="h-4 w-4" />}
              {pending ? "Please wait…" : registering ? "Create account" : "Sign in"}
            </Button>
          </form>
          <p className="mt-5 text-center text-sm text-muted-foreground">
            {registering ? "Already have an account?" : "New to kinfolk?"}{" "}
            <button type="button" className="font-medium text-primary hover:underline" onClick={() => { setRegistering((value) => !value); setError(null); setFieldErrors({}); }}>
              {registering ? "Sign in" : "Create an account"}
            </button>
          </p>
          <Link href="/dashboard" className="sr-only">Return to dashboard</Link>
        </CardContent>
      </Card>
    </main>
  );
}
