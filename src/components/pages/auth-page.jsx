"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

function PasswordField({ registering, id }) {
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
        className="pr-11"
        required
      />
      <button
        type="button"
        aria-label={visible ? "Hide password" : "Show password"}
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

  async function submit(event) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const formData = new FormData(event.currentTarget);
    const payload = Object.fromEntries([...formData.entries()].filter(([, value]) => value !== ""));
    try {
      const response = await fetch(registering ? "/api/auth/register" : "/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Authentication failed.");
      router.replace("/dashboard");
      router.refresh();
    } catch (requestError) {
      setError(requestError.message || "Authentication failed.");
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
          <form onSubmit={submit} className="space-y-4">
            {registering && (
              <>
                <label className="block space-y-1.5 text-sm font-medium">
                  Your name
                  <Input name="name" autoComplete="name" minLength={2} maxLength={100} required />
                </label>
                <label className="block space-y-1.5 text-sm font-medium">
                  Family name <span className="font-normal text-muted-foreground">(optional)</span>
                  <Input name="familyName" autoComplete="organization" minLength={2} maxLength={120} />
                </label>
              </>
            )}
            <label className="block space-y-1.5 text-sm font-medium">
              Email address
              <Input name="email" type="email" autoComplete="email" maxLength={254} required />
            </label>
            <div className="space-y-1.5">
              <label htmlFor="password" className="block text-sm font-medium">Password</label>
              <PasswordField id="password" registering={registering} />
              {registering && <span className="block text-xs font-normal text-muted-foreground">Use at least 12 characters.</span>}
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button className="w-full" type="submit" disabled={pending}>
              {pending ? "Please wait…" : registering ? "Create account" : "Sign in"}
            </Button>
          </form>
          <p className="mt-5 text-center text-sm text-muted-foreground">
            {registering ? "Already have an account?" : "New to kinfolk?"}{" "}
            <button type="button" className="font-medium text-primary hover:underline" onClick={() => { setRegistering((value) => !value); setError(null); }}>
              {registering ? "Sign in" : "Create an account"}
            </button>
          </p>
          <Link href="/dashboard" className="sr-only">Return to dashboard</Link>
        </CardContent>
      </Card>
    </main>
  );
}
