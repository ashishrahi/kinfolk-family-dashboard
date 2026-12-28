"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BellRing, CalendarDays, CheckSquare2, ChevronDown, ChevronRight, CircleHelp,
  Clock3, Heart, LayoutDashboard, ListChecks, Settings2, ShoppingBasket,
  Sparkles, Store, UsersRound, WalletCards,
} from "lucide-react";
import { cn, initials } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useFamily } from "@/components/layout/family-context";

const primaryLinks = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Family Members", href: "/family-members", icon: UsersRound },
];
const eventLinks = [
  ["All Events", "/events", CalendarDays],
  ["Event Planning", "/events/planning", Sparkles],
  ["Guest List", "/events/guests", UsersRound],
  ["Budget & Expenses", "/events/budget", WalletCards],
  ["Vendors", "/events/vendors", Store],
  ["Checklist", "/events/checklist", ListChecks],
  ["Event Schedule", "/events/schedule", Clock3],
];
const secondaryLinks = [
  { label: "Tasks", href: "/tasks", icon: CheckSquare2 },
  { label: "Shopping List", href: "/shopping", icon: ShoppingBasket },
  { label: "Reminders", href: "/reminders", icon: BellRing },
];

function NavLink({ item, pathname, onNavigate, nested = false, collapsed = false }) {
  const active = pathname === item.href
    || (!["/dashboard", "/events"].includes(item.href) && pathname.startsWith(`${item.href}/`));
  const Icon = item.icon;
  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200",
        nested && !collapsed && "ml-4 py-2 text-[13px]",
        collapsed && "justify-center px-0",
        active ? "bg-white/12 text-white" : "text-emerald-50/70 hover:bg-white/8 hover:text-white",
      )}
    >
      {Icon && (!nested || collapsed) && <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-emerald-200" : "text-emerald-100/55")} strokeWidth={1.8} />}
      {nested && !collapsed && <span className={cn("h-1 w-1 rounded-full", active ? "bg-emerald-200" : "bg-white/25")} />}
      {!collapsed && <span>{item.label}</span>}
    </Link>
  );

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent side="right">{item.label}</TooltipContent>
      </Tooltip>
    );
  }
  return (
    link
  );
}

export function Sidebar({ onNavigate, collapsed = false }) {
  const pathname = usePathname();
  const [eventsOpen, setEventsOpen] = useState(pathname.startsWith("/events"));
  useEffect(() => {
    if (pathname.startsWith("/events")) setEventsOpen(true);
  }, [pathname]);
  const { families, family, user, loading: familyLoading, error: familyError, setFamilyId } = useFamily();
  const familyLabel = family?.name || (familyLoading ? "Loading family…" : familyError || "No family selected");
  const eventsButton = (
    <button
      type="button"
      onClick={() => setEventsOpen((open) => !open)}
      aria-expanded={eventsOpen}
      aria-controls="family-event-submenu"
      aria-label={collapsed ? "Family Events" : undefined}
      className={cn(
        "flex min-h-10 w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200",
        collapsed && "justify-center px-0",
        pathname.startsWith("/events") ? "text-white" : "text-emerald-50/70 hover:bg-white/8 hover:text-white",
      )}
    >
      <CalendarDays className="h-[18px] w-[18px] shrink-0 text-emerald-100/55" strokeWidth={1.8} />
      {!collapsed && <><span className="flex-1 text-left">Family Events</span>{eventsOpen ? <ChevronDown className="h-4 w-4 text-emerald-100/50" /> : <ChevronRight className="h-4 w-4 text-emerald-100/50" />}</>}
    </button>
  );

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#183d35] text-white">
      <TooltipProvider delayDuration={150}>
        <Link href="/dashboard" onClick={onNavigate} aria-label="Kinfolk dashboard" className={cn("flex h-[76px] shrink-0 items-center gap-3 px-6", collapsed && "justify-center px-0")}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100/15 text-emerald-100">
            <Heart className="h-[19px] w-[19px]" strokeWidth={1.8} />
          </span>
          {!collapsed && <span className="text-[19px] font-semibold tracking-[-0.035em]">kinfolk<span className="text-emerald-200">.</span></span>}
        </Link>
        <div className={cn("shrink-0 px-4 pb-5", collapsed && "px-3")}>
          {collapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="flex h-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06]" aria-label={familyLabel}>
                  <UsersRound className="h-[18px] w-[18px] text-emerald-100/75" />
                </div>
              </TooltipTrigger>
              <TooltipContent side="right">{familyLabel}</TooltipContent>
            </Tooltip>
          ) : (
            <label className="block rounded-xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5">
              <span className="block text-[11px] font-medium text-emerald-100/65">Your family</span>
              {families.length > 1 ? (
                <select
                  aria-label="Select family"
                  value={family?.id || ""}
                  onChange={(event) => setFamilyId(event.target.value)}
                  className="mt-1 w-full truncate bg-transparent text-sm font-medium text-white outline-none [&>option]:text-foreground"
                >
                  {families.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              ) : <span className="mt-1 block truncate text-sm font-medium">{familyLabel}</span>}
            </label>
          )}
        </div>
        <nav aria-label="Main navigation" className="sidebar-scrollbar min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 pb-3">
          {!collapsed && <p className="mb-2 px-3 pt-1 text-[11px] font-medium text-emerald-100/55">Workspace</p>}
          {primaryLinks.map((item) => <NavLink key={item.href} item={item} pathname={pathname} onNavigate={onNavigate} collapsed={collapsed} />)}
          <div>
            {collapsed ? <Tooltip><TooltipTrigger asChild>{eventsButton}</TooltipTrigger><TooltipContent side="right">Family Events</TooltipContent></Tooltip> : eventsButton}
            {eventsOpen && <div id="family-event-submenu" className={cn("mt-1 space-y-0.5", !collapsed && "border-l border-white/10 pl-1")}>{eventLinks.map(([label, href, icon]) => <NavLink key={href} item={{ label, href, icon }} pathname={pathname} onNavigate={onNavigate} nested collapsed={collapsed} />)}</div>}
          </div>
          {secondaryLinks.map((item) => <NavLink key={item.href} item={item} pathname={pathname} onNavigate={onNavigate} collapsed={collapsed} />)}
        </nav>
        <div className="mt-auto shrink-0 px-3 pb-3 pt-2">
          <Separator className="mb-2 bg-white/10" />
          <NavLink item={{ label: "Settings", href: "/settings", icon: Settings2 }} pathname={pathname} onNavigate={onNavigate} collapsed={collapsed} />
          <NavLink item={{ label: "Help & support", href: "/help", icon: CircleHelp }} pathname={pathname} onNavigate={onNavigate} collapsed={collapsed} />
          {collapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Link href="/settings#profile" onClick={onNavigate} className="mt-2 flex h-11 items-center justify-center rounded-xl bg-white/[0.06] transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200" aria-label="Profile settings">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#d5a890] text-xs font-semibold text-[#452f24]">{initials(user?.name)}</div>
                </Link>
              </TooltipTrigger>
              <TooltipContent side="right">Profile</TooltipContent>
            </Tooltip>
          ) : (
            <Link href="/settings#profile" onClick={onNavigate} className="mt-2 flex items-center gap-3 rounded-xl bg-white/[0.06] p-2.5 transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#d5a890] text-xs font-semibold text-[#452f24]">{initials(user?.name)}</div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium">{user?.name || "Your profile"}</p>
                <p className="truncate text-xs text-emerald-100/60">{family?.role === "OWNER" ? "Family admin" : "Family member"}</p>
              </div>
              <ChevronDown className="h-4 w-4 shrink-0 text-emerald-100/50" />
            </Link>
          )}
        </div>
      </TooltipProvider>
    </div>
  );
}
