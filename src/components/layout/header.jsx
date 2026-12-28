"use client";

import { Bell, ChevronDown, Menu, Search, Sparkles } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Sidebar } from "@/components/layout/sidebar";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useFamily } from "@/components/layout/family-context";
import { redirectToLogin } from "@/lib/auth-client";
import { initials } from "@/lib/utils";

const pageNames = {
  "/dashboard": "Dashboard",
  "/family-members": "Family members",
  "/events": "All events",
  "/events/planning": "Event planning",
  "/events/guests": "Guest list",
  "/events/budget": "Budget & expenses",
  "/events/vendors": "Vendors",
  "/events/checklist": "Checklist",
  "/events/schedule": "Event schedule",
  "/tasks": "Family tasks",
  "/shopping": "Shopping list",
  "/reminders": "Reminders",
  "/settings": "Settings",
  "/help": "Help & support",
};
const searchablePages = Object.entries(pageNames);

function MobileNavigation({ open, onOpenChange }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent id="mobile-sidebar" className="overflow-hidden border-0 p-0" aria-label="Main navigation">
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <Sidebar onNavigate={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

export function Header({ sidebarCollapsed = false, onToggleSidebar = () => {} }) {
  const pathname = usePathname();
  const router = useRouter();
  const { family, user } = useFamily();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const signingOutRef = useRef(false);
  const [signOutError, setSignOutError] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef(null);
  const currentPage = pageNames[pathname] || "Family dashboard";
  const searchResults = searchablePages.filter(([, label]) => (
    label.toLowerCase().includes(searchQuery.trim().toLowerCase())
  )).slice(0, 5);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 1024px)");
    setIsDesktop(mediaQuery.matches);
    const updateViewport = (event) => setIsDesktop(event.matches);
    mediaQuery.addEventListener("change", updateViewport);
    return () => mediaQuery.removeEventListener("change", updateViewport);
  }, []);

  useEffect(() => {
    function focusSearch(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
      if (event.key === "Escape") setSearchOpen(false);
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  async function signOut() {
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    setSignOutError(null);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
      if (response.status === 401) {
        redirectToLogin();
        return;
      }
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Unable to sign out.");
      window.localStorage.removeItem("family-dashboard-family");
      window.location.replace("/login");
    } catch (error) {
      setSignOutError(error.message);
    } finally {
      signingOutRef.current = false;
    }
  }

  function toggleNavigation() {
    if (window.matchMedia("(min-width: 1024px)").matches) onToggleSidebar();
    else setDrawerOpen(true);
  }

  function navigateToFirstSearchResult(event) {
    if (event.key !== "Enter" || !searchResults.length) return;
    event.preventDefault();
    router.push(searchResults[0][0]);
    setSearchQuery("");
    setSearchOpen(false);
  }

  return (
    <header className="sticky top-0 z-30 flex h-[72px] items-center justify-between border-b bg-white/95 px-4 backdrop-blur md:px-8">
      <div className="flex min-w-0 items-center">
        <Button
          variant="ghost"
          size="icon"
          className="mr-2"
          aria-label={isDesktop ? sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar" : drawerOpen ? "Close navigation" : "Open navigation"}
          aria-controls={isDesktop ? "desktop-sidebar" : "mobile-sidebar"}
          aria-expanded={isDesktop ? !sidebarCollapsed : drawerOpen}
          onClick={toggleNavigation}
        >
          <Menu className="h-5 w-5" />
        </Button>
        <MobileNavigation open={drawerOpen} onOpenChange={setDrawerOpen} />
        <div className="min-w-0">
          <div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
            <span>{family?.name || "Workspace"}</span><span className="text-slate-300">/</span><span className="text-foreground">{currentPage}</span>
          </div>
          <p className="truncate text-base font-semibold tracking-[-0.02em] sm:mt-0.5">{currentPage}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 sm:gap-3">
        <div className="relative hidden w-[220px] md:block xl:w-[260px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={searchInputRef}
            aria-label="Find a page"
            aria-autocomplete="list"
            aria-controls="header-search-results"
            placeholder="Find a page..."
            value={searchQuery}
            onChange={(event) => { setSearchQuery(event.target.value); setSearchOpen(true); }}
            onFocus={() => setSearchOpen(true)}
            onKeyDown={navigateToFirstSearchResult}
            onBlur={() => window.setTimeout(() => setSearchOpen(false), 120)}
            className="h-9 w-full rounded-lg border-0 bg-slate-50 pl-9 pr-12 text-sm outline-none ring-1 ring-transparent transition focus:bg-white focus:ring-ring"
          />
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border bg-white px-1.5 py-0.5 text-[11px] text-muted-foreground">Ctrl K</kbd>
          {searchOpen && searchQuery.trim() && (
            <nav id="header-search-results" aria-label="Page search results" className="absolute right-0 top-full z-50 mt-2 w-full overflow-hidden rounded-lg border bg-white p-1 shadow-lg">
              {searchResults.length ? searchResults.map(([href, label]) => (
                <Link
                  key={href}
                  href={href}
                  onClick={() => { setSearchQuery(""); setSearchOpen(false); }}
                  className="block rounded-md px-3 py-2 text-sm hover:bg-muted focus:bg-muted focus:outline-none"
                >
                  {label}
                </Link>
              )) : <p className="px-3 py-2 text-sm text-muted-foreground">No matching pages.</p>}
            </nav>
          )}
        </div>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Link href="/reminders" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground" aria-label="Open reminders">
                <Bell className="h-[18px] w-[18px]" />
              </Link>
            </TooltipTrigger>
            <TooltipContent>Reminders</TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <div className="hidden h-7 w-px bg-border sm:block" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-1.5 transition hover:bg-muted">
              <Avatar className="h-8 w-8"><AvatarFallback className="bg-[#f3e7df] text-[10px] text-[#815a46]">{initials(user?.name)}</AvatarFallback></Avatar>
              <span className="hidden text-left sm:block"><span className="block text-[13px] font-medium leading-tight">{user?.name || "Your profile"}</span><span className="mt-0.5 block text-xs text-muted-foreground">{family?.role === "OWNER" ? "Family admin" : "Family member"}</span></span>
              <ChevronDown className="hidden h-3.5 w-3.5 text-muted-foreground sm:block" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuLabel><span className="block text-sm text-foreground">{user?.name || "Your profile"}</span><span className="font-normal">{user?.email || ""}</span></DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild><Link href="/settings#family"><Sparkles className="h-4 w-4 text-primary" /> Family settings</Link></DropdownMenuItem>
            <DropdownMenuItem asChild><Link href="/settings#profile">Profile details</Link></DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={(event) => { event.preventDefault(); void signOut(); }}>Sign out</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {signOutError && <p role="alert" className="absolute right-4 top-full z-50 mt-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{signOutError}</p>}
    </header>
  );
}
