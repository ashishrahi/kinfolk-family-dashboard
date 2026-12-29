"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight, CalendarDays, Check, CheckCircle2, Clock3, MapPin,
  Plus, ShoppingBasket, Sparkles, UsersRound, WalletCards, CloudSun, RefreshCw,
} from "lucide-react";
import { AddRecordDialog } from "@/components/shared/add-record-dialog";
import { RecordActions } from "@/components/shared/record-actions";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { formatCurrency, formatDate, sumCurrencyAmounts } from "@/lib/utils";
import { workspaceConfig } from "@/data/workspaces";
import {
  createWorkspaceRecord, deleteWorkspaceRecord, editWorkspaceRecord, fetchDashboardData,
  fetchEventRelatedRecords, fetchWorkspaceRecord, updateWorkspaceRecord, workspaceRecordFormValues,
} from "@/lib/family-api";
import { RecordDetails } from "@/components/shared/record-details";
import { useFamily } from "@/components/layout/family-context";
import { notifyToast } from "@/lib/toast-events";
import { formatLocalDashboardDate, greetingForHour } from "@/lib/dashboard-time";

const quickActions = [
  { label: "Add family member", key: "members", icon: UsersRound, color: "bg-rose-50 text-rose-700" },
  { label: "Create an event", key: "events", icon: CalendarDays, color: "bg-amber-50 text-amber-700" },
  { label: "Add a task", key: "tasks", icon: Check, color: "bg-sky-50 text-sky-700" },
  { label: "Add shopping item", key: "shopping", icon: ShoppingBasket, color: "bg-violet-50 text-violet-700" },
];

export function DashboardPage() {
  const { family, user, loading: familyLoading, error: familyError } = useFamily();
  const [dashboardData, setDashboardData] = useState({ events: [], members: [], tasks: [], reminders: [], shopping: [], expenses: [] });
  const [eventOptions, setEventOptions] = useState([]);
  const [memberOptions, setMemberOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pendingTasks, setPendingTasks] = useState(() => new Set());
  const [pendingActions, setPendingActions] = useState(() => new Set());
  const [reloadKey, setReloadKey] = useState(0);
  const [activeRecord, setActiveRecord] = useState(null);
  const [activeWorkspace, setActiveWorkspace] = useState(null);
  const [detailRecord, setDetailRecord] = useState(null);
  const [relatedRecords, setRelatedRecords] = useState(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [localTime, setLocalTime] = useState(null);
  const [weather, setWeather] = useState({ status: "loading" });
  const [weatherReload, setWeatherReload] = useState(0);

  useEffect(() => {
    const updateTime = () => setLocalTime(new Date());
    updateTime();
    const intervalId = window.setInterval(updateTime, 30_000);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setWeather({ status: "loading" });
    fetch("/api/weather", { credentials: "same-origin", signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || "Weather is temporarily unavailable.");
        if (!controller.signal.aborted) setWeather(result.data);
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setWeather({ status: "error", message: requestError.message });
      });
    return () => controller.abort();
  }, [weatherReload]);

  useEffect(() => {
    if (familyLoading) return undefined;
    if (!family) {
      setDashboardData({ events: [], members: [], tasks: [], reminders: [], shopping: [], expenses: [] });
      setError(familyError || "Sign in to load your family dashboard.");
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchDashboardData(family.id, controller.signal)
      .then((result) => {
        setDashboardData(result);
        setEventOptions(result.events.map((event) => ({ id: event.id, name: event.title, date: event.date, location: event.raw?.location, budget: event.budget })));
        setMemberOptions(result.members.map((member) => ({ id: member.id, name: member.title })));
      })
      .catch((requestError) => {
        if (requestError.name !== "AbortError") setError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [family, familyLoading, familyError, reloadKey]);

  const eventList = dashboardData.events
    .filter((event) => new Date(event.date) >= new Date(new Date().toDateString()) && event.status !== "Cancelled")
    .sort((left, right) => new Date(left.date) - new Date(right.date));
  const taskList = dashboardData.tasks.filter((task) => task.status !== "Done");
  const upcomingReminders = dashboardData.reminders.filter((reminder) => reminder.status === "Upcoming").length;
  const featuredEvent = eventList[0];
  const featuredExpenses = dashboardData.expenses.filter((expense) => expense.eventIds?.includes(featuredEvent?.id));
  const featuredSpend = sumCurrencyAmounts(featuredExpenses.map((expense) => expense.amount));
  const featuredBudget = Number(featuredEvent?.budget || 0);
  const recentRecords = [
    ...dashboardData.members.map((item) => ({ ...item, kind: "Family member", href: "/family-members" })),
    ...dashboardData.events.map((item) => ({ ...item, kind: "Family event", href: "/events" })),
    ...dashboardData.tasks.map((item) => ({ ...item, kind: "Task", href: "/tasks" })),
    ...dashboardData.reminders.map((item) => ({ ...item, kind: "Reminder", href: "/reminders" })),
    ...dashboardData.shopping.map((item) => ({ ...item, kind: "Shopping item", href: "/shopping" })),
    ...dashboardData.expenses.map((item) => ({ ...item, kind: "Expense", href: "/events/budget" })),
  ].map((item) => ({ ...item, updated: new Date(item.raw?.updatedAt || item.raw?.createdAt) }))
    .filter((item) => !Number.isNaN(item.updated.getTime()))
    .sort((left, right) => right.updated - left.updated)
    .slice(0, 5);
  const editValues = useMemo(
    () => activeRecord && activeWorkspace ? workspaceRecordFormValues(activeWorkspace, activeRecord) : undefined,
    [activeRecord, activeWorkspace],
  );

  async function recordQuickAction(key, values) {
    const targetWorkspace = key === "members" ? "members" : key;
    const item = await createWorkspaceRecord(targetWorkspace, family.id, values, {
      events: eventOptions,
      members: memberOptions,
    });
    if (key === "members") {
      setDashboardData((current) => ({ ...current, members: [item, ...current.members] }));
      setMemberOptions((current) => [{ id: item.id, name: item.title }, ...current]);
    }
    if (key === "events") {
      setDashboardData((current) => ({ ...current, events: [item, ...current.events] }));
      setEventOptions((current) => [{ id: item.id, name: item.title, date: item.date, location: item.raw?.location, budget: item.budget }, ...current]);
    }
    if (key === "tasks") setDashboardData((current) => ({ ...current, tasks: [item, ...current.tasks] }));
    if (key === "shopping") setDashboardData((current) => ({ ...current, shopping: [item, ...current.shopping] }));
    setReloadKey((current) => current + 1);
    const noun = workspaceConfig[targetWorkspace].noun;
    notifyToast("success", `${noun[0].toUpperCase()}${noun.slice(1)} created successfully.`);
  }

  async function toggleTask(id) {
    const task = taskList.find((item) => item.id === id);
    if (!task || pendingTasks.has(id)) return;
    setPendingTasks((current) => new Set(current).add(id));
    setError(null);
    try {
      const updated = await updateWorkspaceRecord("tasks", family.id, { ...task, status: "Done" }, [], memberOptions);
      setDashboardData((current) => ({
        ...current,
        tasks: current.tasks.map((item) => item.id === id ? updated : item),
      }));
      setReloadKey((current) => current + 1);
      notifyToast("success", "Task updated successfully.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setPendingTasks((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  }

  async function handleRecordAction(action, record, workspace) {
    setActiveRecord(record);
    setActiveWorkspace(workspace);
    setActionError(null);
    setSuccessMessage("");
    if (action === "delete") {
      setDeleteOpen(true);
      return;
    }
    if (action === "edit") {
      setEditOpen(true);
      return;
    }
    setDetailRecord(null);
    setRelatedRecords(null);
    setDetailLoading(true);
    setViewOpen(true);
    try {
      const current = await fetchWorkspaceRecord(workspace, family.id, record, eventOptions, memberOptions);
      const related = workspace === "events"
        ? await fetchEventRelatedRecords(family.id, current.id)
        : null;
      setDetailRecord(current);
      setRelatedRecords(related);
      setActiveRecord(current);
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setDetailLoading(false);
    }
  }

  async function saveRecord(values) {
    const updated = await editWorkspaceRecord(activeWorkspace, family.id, activeRecord, values, eventOptions, memberOptions);
    const collection = activeWorkspace === "events" ? "events" : "tasks";
    setDashboardData((current) => ({
      ...current,
      [collection]: current[collection].map((item) => item.id === updated.id ? updated : item),
    }));
    if (activeWorkspace === "events") {
      setEventOptions((current) => current.map((event) => event.id === updated.id
        ? { ...event, name: updated.title, date: updated.date, location: updated.raw?.location, budget: updated.budget }
        : event));
    }
    setActiveRecord(updated);
    setReloadKey((current) => current + 1);
    notifyToast("success", `${workspaceConfig[activeWorkspace].noun[0].toUpperCase()}${workspaceConfig[activeWorkspace].noun.slice(1)} updated successfully.`);
    return updated;
  }

  async function deleteRecord() {
    if (!activeRecord || pendingActions.has(activeRecord.id)) return;
    const id = activeRecord.id;
    setPendingActions((current) => new Set(current).add(id));
    setActionError(null);
    try {
      await deleteWorkspaceRecord(activeWorkspace, family.id, activeRecord);
      const collection = activeWorkspace === "events" ? "events" : "tasks";
      setDashboardData((current) => ({
        ...current,
        [collection]: current[collection].filter((item) => item.id !== id),
      }));
      if (activeWorkspace === "events") setEventOptions((current) => current.filter((event) => event.id !== id));
      setReloadKey((current) => current + 1);
      notifyToast("success", `${workspaceConfig[activeWorkspace].noun[0].toUpperCase()}${workspaceConfig[activeWorkspace].noun.slice(1)} deactivated successfully.`);
      setDeleteOpen(false);
      setActiveRecord(null);
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setPendingActions((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  }

  return (
    <>
      {error && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"><span>{error}</span><div className="flex gap-3"><Link href="/login" className="font-medium underline underline-offset-2">Sign in</Link><button type="button" className="font-medium underline underline-offset-2" onClick={() => setReloadKey((key) => key + 1)}>Retry</button></div></div>}
      <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 min-h-4 text-xs font-medium tracking-[0.01em] text-primary" aria-live="polite">
            {localTime ? formatLocalDashboardDate(localTime) : ""}
          </p>
          <h1 className="text-[27px] font-semibold leading-tight tracking-[-0.035em] sm:text-[32px]">
            {localTime ? greetingForHour(localTime.getHours()) : "Welcome"}{user?.name ? `, ${user.name.split(" ")[0]}` : ""}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">Here’s what’s happening with your family this week.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <WeatherSummary weather={weather} onRetry={() => setWeatherReload((value) => value + 1)} />
          <Link href="/events/planning"><Button variant="outline"><Sparkles className="h-4 w-4 text-primary" />Plan a celebration<ArrowUpRight className="h-4 w-4 text-muted-foreground" /></Button></Link>
        </div>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard title="Family members" value={dashboardData.members.length} note="In your family" icon={UsersRound} tone="rose" />
        <MetricCard title="Upcoming events" value={eventList.length} note={featuredEvent ? `Next: ${formatDate(featuredEvent.date, { month: "short", day: "numeric" })}` : "No upcoming events"} icon={CalendarDays} tone="amber" />
        <MetricCard title="Pending tasks" value={taskList.length} note="Across your family" icon={CheckCircle2} tone="sky" />
        <MetricCard title="Upcoming reminders" value={upcomingReminders} note="Not yet completed" icon={Clock3} tone="violet" />
      </div>

      {featuredEvent && <Card className="mb-6 overflow-hidden border-0 bg-[#21483f] text-white shadow-soft">
        <div className="flex flex-col justify-between gap-5 p-5 sm:flex-row sm:items-center sm:px-7 sm:py-6">
          <div className="flex items-start gap-4">
            <div className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/10 sm:flex"><CalendarDays className="h-5 w-5 text-emerald-100" /></div>
            <div>
              <div className="flex items-center gap-2"><Badge className="border-white/10 bg-white/10 text-emerald-100 hover:bg-white/10">Coming up next</Badge><span className="text-xs text-white/65">{formatDate(featuredEvent.date)}</span></div>
              <h2 className="mt-2 text-lg font-semibold tracking-tight">{featuredEvent.title}</h2>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/65"><span className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />{formatDate(featuredEvent.date, { weekday: "long", month: "long", day: "numeric" })}</span><span className="hidden text-white/25 sm:inline">·</span><span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{featuredEvent.detail || "Location not set"}</span></p>
            </div>
          <RecordActions record={featuredEvent} onView={() => handleRecordAction("view", featuredEvent, "events")} onEdit={() => handleRecordAction("edit", featuredEvent, "events")} onDelete={() => handleRecordAction("delete", featuredEvent, "events")} disabled={pendingActions.has(featuredEvent.id)} />
          </div>
          <Link href="/events/planning" className="inline-flex h-9 items-center justify-center gap-2 self-start rounded-lg bg-white px-3.5 text-xs font-medium text-[#21483f] transition hover:bg-emerald-50 sm:self-auto">View event plan<ArrowUpRight className="h-3.5 w-3.5" /></Link>
        </div>
      </Card>}

      <div className="grid items-start gap-5 xl:grid-cols-[1.4fr_0.85fr]">
        <div className="space-y-5">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
              <div><CardTitle className="text-[15px]">Upcoming events</CardTitle><p className="mt-1 text-xs text-muted-foreground">A few dates to look forward to</p></div>
              <Link href="/events" className="text-xs font-medium text-primary hover:underline">View all</Link>
            </CardHeader>
            <CardContent className="pt-1">
              <div className="divide-y">
                {eventList.slice(0, 4).map((event) => (
                  <div key={event.id} className="flex gap-3 py-4 first:pt-2">
                    <div className="flex h-[54px] w-[52px] shrink-0 flex-col items-center justify-center rounded-lg bg-secondary text-primary">
                      <span className="text-[11px] font-medium">{formatDate(event.date, { month: "short" })}</span>
                      <span className="text-lg font-semibold leading-5">{formatDate(event.date, { day: "numeric" })}</span>
                    </div>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <div className="flex flex-wrap items-center gap-2"><h3 className="truncate text-sm font-medium">{event.title}</h3><Badge variant="outline" className="text-xs">{event.category}</Badge></div>
                      <p className="mt-1.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground"><MapPin className="h-3 w-3 shrink-0" />{event.detail}</p>
                    </div>
                    <div className="hidden pt-1 sm:block"><StatusBadge>{event.status}</StatusBadge></div>
                    <RecordActions record={event} onView={() => handleRecordAction("view", event, "events")} onEdit={() => handleRecordAction("edit", event, "events")} onDelete={() => handleRecordAction("delete", event, "events")} disabled={pendingActions.has(event.id)} />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
              <div><CardTitle className="text-[15px]">Pending tasks</CardTitle><p className="mt-1 text-xs text-muted-foreground">A little progress goes a long way</p></div>
              <Link href="/tasks" className="text-xs font-medium text-primary hover:underline">View all</Link>
            </CardHeader>
            <CardContent className="pt-1">
              <div className="divide-y">
                {taskList.slice(0, 4).map((task) => (
                  <div key={task.id} className="flex items-center gap-3 py-3.5">
                    <Checkbox checked={false} disabled={pendingTasks.has(task.id)} onCheckedChange={() => toggleTask(task.id)} aria-label={`Complete ${task.title}`} />
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{task.title}</p><p className="mt-1 text-xs text-muted-foreground">{task.detail ? `Assigned to ${task.detail} · ` : ""}Due {formatDate(task.date, { month: "short", day: "numeric" })}</p></div>
                    <Badge variant={task.category === "High priority" ? "warning" : "muted"} className="hidden sm:inline-flex">{task.category.replace(" priority", "")}</Badge>
                    <RecordActions record={task} onView={() => handleRecordAction("view", task, "tasks")} onEdit={() => handleRecordAction("edit", task, "tasks")} onDelete={() => handleRecordAction("delete", task, "tasks")} disabled={pendingActions.has(task.id)} />
                  </div>
                ))}
                {!taskList.length && <p className="py-6 text-center text-sm text-muted-foreground">{loading ? "Loading tasks…" : "You’re all caught up. Nice work!"}</p>}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-[15px]">Quick actions</CardTitle><p className="text-xs text-muted-foreground">A shortcut for the little things</p></CardHeader>
            <CardContent className="grid grid-cols-2 gap-2.5">
              {quickActions.map(({ label, key, icon: Icon, color }) => family ? (
                <AddRecordDialog key={key} config={workspaceConfig[key]} events={eventOptions} members={memberOptions} onAdd={(values) => recordQuickAction(key, values)} triggerLabel={label} triggerClassName="h-auto min-h-[92px] w-full flex-col items-start justify-between gap-3 rounded-xl border bg-white p-3 text-left text-foreground shadow-none hover:bg-muted/50 hover:text-foreground">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${color}`}><Icon className="h-4 w-4" /></span>
                  <span>{label}</span>
                </AddRecordDialog>
              ) : null)}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-3"><div><CardTitle className="text-[15px]">Recently updated</CardTitle><p className="mt-1 text-xs text-muted-foreground">Latest family records</p></div></CardHeader>
            <CardContent className="pt-1">
              <div className="divide-y">
                {recentRecords.map((item) => (
                  <Link key={`${item.kind}-${item.id}`} href={item.href} className="flex items-center justify-between gap-3 py-3 first:pt-1">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{item.title}</span>
                      <span className="mt-1 block text-xs text-muted-foreground">{item.kind}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground"><Clock3 className="h-3 w-3" />{formatDate(item.updated, { month: "short", day: "numeric" })}</span>
                  </Link>
                ))}
                {!recentRecords.length && <p className="py-5 text-sm text-muted-foreground">{loading ? "Loading recent records…" : "Recently updated family records will appear here."}</p>}
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 bg-[#f2eee5] shadow-none">
            <CardContent className="flex gap-3 p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-amber-700"><WalletCards className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{featuredEvent ? `${featuredEvent.title} budget` : "Event budget"}</p><p className="mt-1 text-xs text-muted-foreground">{formatCurrency(featuredSpend)} of {formatCurrency(featuredBudget)} planned</p><Progress value={featuredBudget > 0 ? Math.min((featuredSpend / featuredBudget) * 100, 100) : 0} className="mt-3 h-1.5 bg-white" /></div>
              <Link href="/events/budget" aria-label="View event budget" title="View event budget" className="pt-1 text-muted-foreground hover:text-foreground"><ArrowUpRight className="h-4 w-4" /></Link>
            </CardContent>
          </Card>
        </div>
      </div>
      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{detailRecord?.title || activeRecord?.title || "Record details"}</DialogTitle>
            <DialogDescription>Record details from your family workspace.</DialogDescription>
          </DialogHeader>
          {detailLoading && <p role="status" className="text-sm text-muted-foreground">Loading record details…</p>}
          {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}
          {detailRecord && <RecordDetails record={detailRecord} events={eventOptions} members={memberOptions} relatedRecords={relatedRecords} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setViewOpen(false)}>Close</Button>
            {detailRecord && <Button type="button" onClick={() => { setActiveRecord(detailRecord); setViewOpen(false); setEditOpen(true); }}>Edit record</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {activeWorkspace && <AddRecordDialog
        config={workspaceConfig[activeWorkspace]}
        onAdd={saveRecord}
        events={eventOptions}
        members={memberOptions}
        open={editOpen}
        onOpenChange={setEditOpen}
        initialValues={editValues}
        dialogTitle={`Edit ${workspaceConfig[activeWorkspace].noun}`}
        submitLabel="Save changes"
        hideTrigger
      />}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Move {activeWorkspace ? workspaceConfig[activeWorkspace].noun : "record"} to inactive?</DialogTitle>
            <DialogDescription><strong>{activeRecord?.title}</strong> will be hidden from active records. You can restore it later.</DialogDescription>
          </DialogHeader>
          {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button type="button" variant="destructive" onClick={deleteRecord} disabled={!activeRecord || pendingActions.has(activeRecord.id)}>
              {activeRecord && pendingActions.has(activeRecord.id) ? "Moving…" : "Move to inactive"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function MetricCard({ title, value, note, icon: Icon, tone }) {
  const tones = {
    rose: "bg-rose-50 text-rose-700",
    amber: "bg-amber-50 text-amber-700",
    sky: "bg-sky-50 text-sky-700",
    violet: "bg-violet-50 text-violet-700",
  };
  return (
    <Card>
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-start justify-between">
          <p className="text-[13px] font-medium text-muted-foreground">{title}</p>
          <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tones[tone]}`}><Icon className="h-[17px] w-[17px]" strokeWidth={1.8} /></span>
        </div>
        <div className="mt-3 flex items-baseline gap-2"><p className="text-[26px] font-semibold tracking-[-0.025em]">{value}</p><p className="truncate text-xs text-muted-foreground">{note}</p></div>
      </CardContent>
    </Card>
  );
}

function WeatherSummary({ weather, onRetry }) {
  return (
    <div className="flex min-h-10 items-center gap-2 rounded-lg border bg-white px-3 py-2 text-xs" aria-live="polite">
      <CloudSun aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-600" />
      {weather.status === "loading" && <span role="status" className="text-muted-foreground">Loading weather…</span>}
      {weather.status === "available" && (
        <span className="text-foreground">
          <span className="font-medium">{weather.temperatureC}°C · {weather.condition}</span>
          <span className="ml-1 text-muted-foreground">· {weather.location}</span>
        </span>
      )}
      {weather.status === "unavailable" && (
        <span className="text-muted-foreground">Weather location not configured</span>
      )}
      {weather.status === "error" && (
        <>
          <span className="text-muted-foreground">Weather unavailable</span>
          <button type="button" onClick={onRetry} aria-label="Retry weather loading" title="Retry weather loading" className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        </>
      )}
    </div>
  );
}
