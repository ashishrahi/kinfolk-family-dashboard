import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center px-6 text-center">
      <div className="max-w-md">
        <p className="text-sm font-medium text-primary">Kinfolk</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em]">Page not found</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          The page you’re looking for may have moved or no longer exists.
        </p>
        <Link href="/dashboard" className="mt-6 inline-flex text-sm font-medium text-primary hover:underline">
          Return to dashboard
        </Link>
      </div>
    </main>
  );
}
