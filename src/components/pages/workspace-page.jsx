"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpDown, CalendarDays, CheckCircle2, Circle, Clock3, Filter, MapPin, Search, X,
} from "lucide-react";
import { AddRecordDialog } from "@/components/shared/add-record-dialog";
import { RecordActions } from "@/components/shared/record-actions";
import { RecordDetails } from "@/components/shared/record-details";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PageHeading } from "@/components/shared/page-heading";
import { StatusBadge } from "@/components/shared/status-badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Pagination, PaginationContent, PaginationEllipsis, PaginationItem, PaginationLink,
  PaginationNext, PaginationPrevious,
} from "@/components/ui/pagination";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency, formatDate, initials, sumCurrencyAmounts } from "@/lib/utils";
import { workspaceConfig } from "@/data/workspaces";
import {
  createWorkspaceRecord, deleteWorkspaceRecord, editWorkspaceRecord, fetchEventRelatedRecords,
  fetchWorkspaceData, fetchWorkspaceRecord, restoreWorkspaceRecord, updateWorkspaceRecord,
  workspaceRecordFormValues,
} from "@/lib/family-api";
import { useFamily } from "@/components/layout/family-context";
import { notifyToast } from "@/lib/toast-events";

const avatarColors = ["bg-rose-100 text-rose-700", "bg-sky-100 text-sky-700", "bg-amber-100 text-amber-700", "bg-violet-100 text-violet-700", "bg-emerald-100 text-emerald-700"];

function paginationPages(page, totalPages) {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, "ellipsis-right", totalPages];
  if (page >= totalPages - 3) return [1, "ellipsis-left", totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  return [1, "ellipsis-left", page - 1, page, page + 1, "ellipsis-right", totalPages];
}

function ToggleStatus({ item, workspace, onToggle, disabled }) {
  const interactive = ["tasks", "checklist", "shopping", "reminders"].includes(workspace);
  if (!interactive) return <StatusBadge>{item.status || "Planning"}</StatusBadge>;
  const complete = ["Done", "Purchased", "Completed"].includes(item.status);
  return (
    <button type="button" onClick={() => onToggle(item.id)} disabled={disabled} className="inline-flex items-center gap-2 text-left disabled:opacity-50" aria-label={`${complete ? "Reopen" : "Complete"} ${item.title}`}>
      {complete ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <Circle className="h-4 w-4 text-slate-300 transition hover:text-primary" />}
      <StatusBadge>{item.status || "To do"}</StatusBadge>
    </button>
  );
}

function SearchAndFilters({
  config, options, query, setQuery, filter, setFilter, events, eventFilter, setEventFilter,
  members, familyMemberFilter, setFamilyMemberFilter,
  showFilters = true, sortOrder, setSortOrder, onClearFilters,
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input aria-label={config.placeholder} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={config.placeholder} className="bg-white pl-9" />
      </div>
      {showFilters && config.filters.length > 1 && (
        <div className="relative">
          <Filter aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <select aria-label="Filter records" value={filter} onChange={(event) => setFilter(event.target.value)} className="h-10 rounded-lg border bg-white py-2 pl-9 pr-3 text-sm text-muted-foreground outline-none focus:ring-2 focus:ring-ring">
            {options.map((option) => <option key={option}>{option}</option>)}
          </select>
        </div>
      )}
      {events.length > 0 && (
        <div className="relative">
          <Filter aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <select aria-label="Filter by family event" value={eventFilter} onChange={(event) => setEventFilter(event.target.value)} className="h-10 rounded-lg border bg-white py-2 pl-9 pr-3 text-sm text-muted-foreground outline-none focus:ring-2 focus:ring-ring">
            <option value="">All family events</option>
            {events.map((event) => <option key={event.id} value={event.id}>{event.name}</option>)}
          </select>
        </div>
      )}
      {config.noun === "guest" && (
        <div className="relative">
          <Filter aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <select aria-label="Filter by family member" value={familyMemberFilter} onChange={(event) => setFamilyMemberFilter(event.target.value)} className="h-10 rounded-lg border bg-white py-2 pl-9 pr-3 text-sm text-muted-foreground outline-none focus:ring-2 focus:ring-ring">
            <option value="">All Family Members</option>
            <option value="unassigned">Not Assigned</option>
            {members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
          </select>
        </div>
      )}
      <div className="relative">
        <ArrowUpDown aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <select aria-label="Sort records" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} className="h-10 rounded-lg border bg-white py-2 pl-9 pr-3 text-sm text-muted-foreground outline-none focus:ring-2 focus:ring-ring">
          <option value="desc">Newest first</option>
          <option value="asc">Oldest first</option>
        </select>
      </div>
      {onClearFilters && <Button type="button" variant="outline" onClick={onClearFilters}><X aria-hidden="true" className="h-4 w-4" />Clear filters</Button>}
    </div>
  );
}

function PaginationControls({ meta, pageSize, onPageChange, onPageSizeChange }) {
  const start = meta.total ? (meta.page - 1) * meta.limit + 1 : 0;
  const end = Math.min(meta.page * meta.limit, meta.total);
  const pages = paginationPages(meta.page, meta.totalPages);
  return (
    <div className="mt-5 flex flex-col items-center justify-between gap-3 sm:flex-row">
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-muted-foreground sm:justify-start">
        <span>Showing {start}–{end} of {meta.total} records</span>
        <label className="flex items-center gap-2">
          <span>Rows per page</span>
          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            className="h-8 rounded-md border bg-white px-2 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring"
          >
            {[10, 20, 50].map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
      </div>
      <Pagination>
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious disabled={!meta.hasPrevPage} onClick={() => onPageChange(meta.page - 1)} />
          </PaginationItem>
          {pages.map((page) => typeof page === "number"
            ? (
              <PaginationItem key={page}>
                <PaginationLink
                  isActive={page === meta.page}
                  aria-label={`Go to page ${page}`}
                  onClick={() => onPageChange(page)}
                >
                  {page}
                </PaginationLink>
              </PaginationItem>
            )
            : <PaginationItem key={page}><PaginationEllipsis /></PaginationItem>)}
          <PaginationItem>
            <PaginationNext disabled={!meta.hasNextPage} onClick={() => onPageChange(meta.page + 1)} />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}

function MemberCards({ records, onAction, pendingIds }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {records.map((item, index) => (
        <Card key={item.id}>
          <CardContent className="p-5">
            <div className="flex items-start gap-3">
              <Avatar className={`h-12 w-12 ${item.color || avatarColors[index % avatarColors.length]}`}><AvatarFallback className={item.color || avatarColors[index % avatarColors.length]}>{initials(item.title)}</AvatarFallback></Avatar>
              <div className="min-w-0 flex-1 pt-0.5">
                <h3 className="truncate text-sm font-semibold">{item.title}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{item.category}</p>
              </div>
              <div className="flex items-center gap-1">
                <Badge variant="secondary">{item.category}</Badge>
                <RecordActions record={item} onView={() => onAction("view", item)} onEdit={() => onAction("edit", item)} onDelete={() => onAction("delete", item)} disabled={pendingIds.has(item.id)} />
              </div>
            </div>
            <Separator className="my-4" />
            <div className="space-y-2.5 text-xs text-muted-foreground">
              <p className="flex items-center gap-2"><CalendarDays className="h-3.5 w-3.5" /> Birthday · {formatDate(item.date)}</p>
              <p className="truncate">{item.detail}</p>
              <p>{item.phone || "Add a phone number"}</p>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function EventCards({ records, onAction, pendingIds }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {records.map((item, index) => (
        <Card key={item.id} className="overflow-hidden">
          <div className={`h-1.5 ${["bg-rose-300", "bg-amber-300", "bg-sky-300", "bg-violet-300"][index % 4]}`} />
          <CardContent className="p-5">
            <div className="flex items-center justify-between gap-2">
              <Badge variant="secondary">{item.category}</Badge>
              <div className="flex items-center gap-1">
                <StatusBadge>{item.status}</StatusBadge>
                <RecordActions record={item} onView={() => onAction("view", item)} onEdit={() => onAction("edit", item)} onDelete={() => onAction("delete", item)} disabled={pendingIds.has(item.id)} />
              </div>
            </div>
            <h3 className="mt-4 text-base font-semibold leading-snug tracking-[-0.02em]">{item.title}</h3>
            <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" />{formatDate(item.date)}</p>
            <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"><MapPin className="h-3.5 w-3.5" />{item.detail}</p>
            {item.budget > 0 && <p className="mt-3 text-xs font-medium text-foreground">Budget · {formatCurrency(item.budget)}</p>}
            {item.description && <p className="mt-3 line-clamp-2 text-xs leading-5 text-muted-foreground">{item.description}</p>}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function RecordTable({ records, workspace, onAction, pendingIds }) {
  const isGuestList = workspace === "guests";
  const columns = isGuestList
    ? ["Guest", "Family Member", "Family / group", "Phone number", "Attendees", "RSVP"]
    : workspace === "budget"
      ? ["Expense", "Category", "Date", "Payment", "Amount"]
      : ["Vendor", "Category", "Contact", "Payment status", "Amount"];
  return (
    <>
      <div className="divide-y overflow-hidden rounded-xl border bg-white md:hidden">
        {records.map((item) => (
          <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-4">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{item.title}</p>
              <p className="mt-1 truncate text-xs text-muted-foreground">{item.category} · {item.detail || formatDate(item.date, { month: "short", day: "numeric" })}</p>
              {isGuestList && <p className="mt-1 text-xs text-muted-foreground">{item.familyMemberName || "Not Assigned"}</p>}
              {isGuestList && <p className="mt-1 text-xs text-muted-foreground">{item.amount || 1} attendee{Number(item.amount || 1) === 1 ? "" : "s"}</p>}
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              {isGuestList ? <StatusBadge>{item.status || "Pending"}</StatusBadge> : <StatusBadge>{item.status}</StatusBadge>}
              {!isGuestList && <span className="text-xs font-medium">{formatCurrency(item.amount)}</span>}
              <RecordActions record={item} onView={() => onAction("view", item)} onEdit={() => onAction("edit", item)} onDelete={() => onAction("delete", item)} disabled={pendingIds.has(item.id)} />
            </div>
          </div>
        ))}
      </div>
      <div className="hidden overflow-hidden rounded-xl border bg-white md:block">
        <Table>
          <TableHeader><TableRow className="bg-slate-50/80 hover:bg-slate-50/80">{columns.map((column) => <TableHead key={column}>{column}</TableHead>)}<TableHead className="w-12"><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader>
          <TableBody>
            {records.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="font-medium">{item.title}</TableCell>
                {isGuestList && <TableCell className="text-muted-foreground">{item.familyMemberName || "Not Assigned"}</TableCell>}
                <TableCell className="text-muted-foreground">{item.category}</TableCell>
                <TableCell className="text-muted-foreground">{isGuestList || workspace === "vendors" ? item.detail : formatDate(item.date, { month: "short", day: "numeric", year: "numeric" })}</TableCell>
                <TableCell>{isGuestList ? `${item.amount || 1} attendee${Number(item.amount || 1) === 1 ? "" : "s"}` : <StatusBadge>{item.status}</StatusBadge>}</TableCell>
                <TableCell className="text-right font-medium">{isGuestList ? <StatusBadge>{item.status || "Pending"}</StatusBadge> : formatCurrency(item.amount)}</TableCell>
                <TableCell><RecordActions record={item} onView={() => onAction("view", item)} onEdit={() => onAction("edit", item)} onDelete={() => onAction("delete", item)} disabled={pendingIds.has(item.id)} /></TableCell>
              </TableRow>
            ))}
            {!records.length && <TableRow><TableCell colSpan={columns.length + 1} className="py-12 text-center text-muted-foreground">Nothing here yet. Add your first one to get started.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      {!records.length && <div className="md:hidden"><EmptyResults /></div>}
    </>
  );
}

function ChecklistView({ records, onToggle, onAction, pendingIds }) {
  const completed = records.filter((item) => item.status === "Done").length;
  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between gap-4">
          <div><CardTitle className="text-sm">Wedding preparation</CardTitle><p className="mt-1 text-xs text-muted-foreground">{completed} of {records.length} items complete</p></div>
          <span className="text-sm font-semibold text-primary">{records.length ? Math.round((completed / records.length) * 100) : 0}%</span>
        </div>
        <Progress value={records.length ? (completed / records.length) * 100 : 0} className="mt-3" />
      </CardHeader>
      <div className="divide-y px-5 pb-2">
        {records.map((item) => (
          <div key={item.id} className="flex items-center gap-3 py-4">
            <Checkbox checked={item.status === "Done"} disabled={pendingIds.has(item.id)} onCheckedChange={() => onToggle(item.id)} aria-label={`Mark ${item.title} complete`} />
            <div className="min-w-0 flex-1"><p className={`text-sm font-medium ${item.status === "Done" ? "text-muted-foreground line-through" : ""}`}>{item.title}</p><p className="mt-1 text-xs text-muted-foreground">{item.detail} · Due {formatDate(item.date, { month: "short", day: "numeric" })}</p></div>
            <Badge variant={item.category === "High priority" ? "warning" : "muted"}>{item.category}</Badge>
            <RecordActions record={item} onView={() => onAction("view", item)} onEdit={() => onAction("edit", item)} onDelete={() => onAction("delete", item)} disabled={pendingIds.has(item.id)} />
          </div>
        ))}
        {!records.length && <EmptyResults />}
      </div>
    </Card>
  );
}

function ScheduleView({ records, onAction, pendingIds }) {
  const orderedRecords = [...records].sort((left, right) => (
    new Date(left.date) - new Date(right.date) || (left.time || "").localeCompare(right.time || "")
  ));
  return (
    <Card><CardContent className="p-5 sm:p-7">
      <div className="mb-7 flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="h-4 w-4 text-primary" />Event schedule</div>
      <div className="space-y-0">
        {orderedRecords.map((item, index) => (
          <div key={item.id} className="relative flex gap-4 pb-8 last:pb-0 sm:gap-6">
            {index < records.length - 1 && <span className="absolute bottom-0 left-[67px] top-4 w-px bg-border sm:left-[79px]" />}
            <span className="w-12 shrink-0 pt-0.5 text-right text-xs font-semibold text-primary sm:w-14">{item.status}</span>
            <span className="relative z-10 mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-white"><span className="h-1.5 w-1.5 rounded-full bg-primary" /></span>
            <div className="min-w-0 flex-1"><h3 className="text-sm font-semibold">{item.title}</h3><p className="mt-1 text-xs text-muted-foreground">{item.category}</p><p className="mt-2 text-xs text-muted-foreground">{item.eventName} · {formatDate(item.date)}{item.eventVenue ? ` · ${item.eventVenue}` : ""}</p><p className="mt-1 text-xs text-muted-foreground">Responsible · {item.detail || "Not assigned"}</p></div>
            <RecordActions record={item} onView={() => onAction("view", item)} onEdit={() => onAction("edit", item)} onDelete={() => onAction("delete", item)} disabled={pendingIds?.has(item.id)} />
          </div>
        ))}
        {!orderedRecords.length && <EmptyResults />}
      </div>
    </CardContent></Card>
  );
}

function PlanningView({ records, onAction, pendingIds }) {
  const orderedFunctions = [...records].sort((left, right) => (
    new Date(left.date) - new Date(right.date) || (left.time || "").localeCompare(right.time || "")
  ));
  return (
    <Card>
      <div className="divide-y">
        {orderedFunctions.map((item) => (
          <div key={item.id} className="flex items-start gap-3 px-4 py-4 sm:px-5">
            <div className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-primary"><CalendarDays className="h-4 w-4" /></div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold">{item.title}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{item.detail || "Event"} · {formatDate(item.date)}{item.time ? ` · ${item.time}` : ""}</p>
              {item.category && <p className="mt-1 text-xs text-muted-foreground">{item.category}</p>}
              {item.description && <p className="mt-2 text-sm leading-5 text-muted-foreground">{item.description}</p>}
            </div>
            <RecordActions record={item} onView={() => onAction("view", item)} onEdit={() => onAction("edit", item)} onDelete={() => onAction("delete", item)} disabled={pendingIds.has(item.id)} />
          </div>
        ))}
        {!records.length && <EmptyResults />}
      </div>
    </Card>
  );
}

function SummaryStrip({ workspace, records, events, total }) {
  if (workspace === "budget") {
    const estimated = sumCurrencyAmounts(events.map((event) => event.budget));
    const spent = sumCurrencyAmounts(records.map((record) => record.amount));
    const remaining = estimated - spent;
    return <div className="mb-5 grid gap-3 sm:grid-cols-3">{[
      ["Estimated budget", formatCurrency(estimated), "Across family events"],
      ["Expenses so far", formatCurrency(spent), `${records.length} recorded expenses`],
      ["Remaining", formatCurrency(remaining), estimated > 0 ? `${Math.round((remaining / estimated) * 100)}% of budget left` : "Add an event budget"],
    ].map(([label, value, note]) => <Card key={label}><CardContent className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-xl font-semibold">{value}</p><p className="mt-1 text-xs text-muted-foreground">{note}</p></CardContent></Card>)}</div>;
  }
  if (workspace === "shopping") {
    const total = sumCurrencyAmounts(records.filter((item) => item.status !== "Purchased").map((item) => item.amount));
    return <Card className="mb-5"><CardContent className="flex flex-wrap items-center justify-between gap-4 p-4"><div><p className="text-xs text-muted-foreground">Estimated pending spend</p><p className="mt-1 text-xl font-semibold">{formatCurrency(total)}</p></div><div className="text-right"><p className="text-xs text-muted-foreground">Purchased</p><p className="mt-1 text-sm font-semibold">{records.filter((item) => item.status === "Purchased").length} of {records.length} items</p></div></CardContent></Card>;
  }
  return null;
}

function EmptyResults() {
  return <div className="px-5 py-12 text-center text-sm text-muted-foreground">Nothing here yet. Add your first one to get started.</div>;
}

export function WorkspacePage({ workspace }) {
  const config = workspaceConfig[workspace];
  const { family, loading: familyLoading, error: familyError, refresh } = useFamily();
  const [records, setRecords] = useState([]);
  const [events, setEvents] = useState([]);
  const [members, setMembers] = useState([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState(config.filters[0]);
  const [eventFilter, setEventFilter] = useState("");
  const [familyMemberFilter, setFamilyMemberFilter] = useState("");
  const [reminderView, setReminderView] = useState("Upcoming");
  const [inactive, setInactive] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortOrder, setSortOrder] = useState("desc");
  const [meta, setMeta] = useState({
    page: 1, limit: 10, total: 0, totalPages: 0, hasNextPage: false, hasPrevPage: false,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pendingIds, setPendingIds] = useState(() => new Set());
  const [reloadKey, setReloadKey] = useState(0);
  const [activeRecord, setActiveRecord] = useState(null);
  const [detailRecord, setDetailRecord] = useState(null);
  const [relatedRecords, setRelatedRecords] = useState(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);
  const [deleteError, setDeleteError] = useState(null);

  useEffect(() => {
    setPage(1);
    setPageSize(10);
    setQuery("");
    setFilter(config.filters[0]);
    setEventFilter("");
    setFamilyMemberFilter("");
    setReminderView("Upcoming");
    setInactive(false);
    setSortOrder("desc");
  }, [workspace, config]);

  useEffect(() => {
    if (familyLoading) {
      setLoading(true);
      setError(null);
      return undefined;
    }
    if (!family) {
      setRecords([]);
      setEvents([]);
      setMembers([]);
      setMeta({ page: 1, limit: pageSize, total: 0, totalPages: 0, hasNextPage: false, hasPrevPage: false });
      setError(familyError || "Sign in to load family records.");
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchWorkspaceData(workspace, family.id, controller.signal, {
      page,
      limit: pageSize,
      search: query,
      filter,
      eventFilter,
      familyMemberFilter,
      inactive,
      reminderView,
      sortOrder,
    })
      .then((result) => {
        if (controller.signal.aborted) return;
        setRecords(result.records);
        setEvents(result.events);
        setMembers(result.members);
        setMeta(result.meta);
        if (result.meta.totalPages > 0 && page > result.meta.totalPages) {
          setPage(result.meta.totalPages);
        }
      })
      .catch((requestError) => {
        if (!controller.signal.aborted && requestError.name !== "AbortError") setError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [workspace, family, familyLoading, familyError, page, pageSize, query, filter, eventFilter, familyMemberFilter, inactive, reminderView, sortOrder, reloadKey]);

  const updateQuery = (value) => {
    setQuery(value);
    setPage(1);
  };
  const updateFilter = (value) => {
    setFilter(value);
    setPage(1);
  };
  const updateEventFilter = (value) => {
    setEventFilter(value);
    setPage(1);
  };
  const updateFamilyMemberFilter = (value) => {
    setFamilyMemberFilter(value);
    setPage(1);
  };
  const updateSortOrder = (value) => {
    setSortOrder(value);
    setPage(1);
  };
  const updatePageSize = (value) => {
    setPageSize(value);
    setPage(1);
  };
  const filterOptions = useMemo(() => {
    if (["guests", "reminders"].includes(workspace)) return config.filters;
    if (workspace === "shopping") return config.filters;
    const configured = new Set(config.filters);
    const recordCategories = records.map((item) => item.category).filter((category) => category && !configured.has(category));
    return [...config.filters, ...new Set(recordCategories)];
  }, [config, records, workspace]);
  const editValues = useMemo(
    () => activeRecord ? workspaceRecordFormValues(workspace, activeRecord) : undefined,
    [workspace, activeRecord],
  );

  async function handleRecordAction(action, record) {
    setActiveRecord(record);
    if (action === "delete") {
      setDeleteError(null);
      setDeleteOpen(true);
      return;
    }
    if (action === "edit") {
      setEditOpen(true);
      return;
    }
    setDetailRecord(null);
    setRelatedRecords(null);
    setDetailError(null);
    setDetailLoading(true);
    setViewOpen(true);
    try {
      const current = await fetchWorkspaceRecord(workspace, family.id, record, events, members);
      const related = workspace === "events"
        ? await fetchEventRelatedRecords(family.id, current.id)
        : null;
      setDetailRecord(current);
      setRelatedRecords(related);
      setActiveRecord(current);
    } catch (requestError) {
      setDetailError(requestError.message);
    } finally {
      setDetailLoading(false);
    }
  }

  async function addRecord(values) {
    const item = await createWorkspaceRecord(workspace, family.id, values, { events, members });
    setReloadKey((key) => key + 1);
    notifyToast("success", `${config.noun[0].toUpperCase()}${config.noun.slice(1)} created successfully.`);
    return item;
  }
  async function saveRecord(values) {
    const updated = await editWorkspaceRecord(workspace, family.id, activeRecord, values, events, members);
    setRecords((current) => current.map((item) => item.id === updated.id ? updated : item));
    setActiveRecord(updated);
    setReloadKey((key) => key + 1);
    notifyToast("success", `${config.noun[0].toUpperCase()}${config.noun.slice(1)} updated successfully.`);
    return updated;
  }
  async function confirmDelete() {
    if (!activeRecord || pendingIds.has(activeRecord.id)) return;
    const id = activeRecord.id;
    setPendingIds((current) => new Set(current).add(id));
    setDeleteError(null);
    try {
      await deleteWorkspaceRecord(workspace, family.id, activeRecord);
      setRecords((current) => current.filter((item) => item.id !== id));
      setReloadKey((key) => key + 1);
      notifyToast("success", `${config.noun[0].toUpperCase()}${config.noun.slice(1)} deactivated successfully.`);
      setDeleteOpen(false);
      setActiveRecord(null);
    } catch (requestError) {
      setDeleteError(requestError.message);
    } finally {
      setPendingIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  }
  async function restoreRecord(record) {
    if (pendingIds.has(record.id)) return;
    setPendingIds((current) => new Set(current).add(record.id));
    setError(null);
    try {
      await restoreWorkspaceRecord(workspace, family.id, record);
      setRecords((current) => current.filter((item) => item.id !== record.id));
      setReloadKey((key) => key + 1);
      notifyToast("success", `${config.noun[0].toUpperCase()}${config.noun.slice(1)} restored successfully.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setPendingIds((current) => {
        const next = new Set(current);
        next.delete(record.id);
        return next;
      });
    }
  }
  async function toggleRecord(id) {
    const currentRecord = records.find((item) => item.id === id);
    if (!currentRecord || pendingIds.has(id)) return;
    const nextStatus = workspace === "shopping"
      ? currentRecord.status === "Purchased" ? "To buy" : "Purchased"
      : workspace === "reminders"
        ? currentRecord.status === "Completed" ? "Upcoming" : "Completed"
        : currentRecord.status === "Done" ? "To do" : "Done";
    setPendingIds((current) => new Set(current).add(id));
    setError(null);
    try {
      const updated = await updateWorkspaceRecord(
        workspace, family.id, { ...currentRecord, status: nextStatus }, events, members,
      );
      setRecords((current) => current.map((item) => item.id === id ? updated : item));
      setReloadKey((key) => key + 1);
      notifyToast("success", `${config.noun[0].toUpperCase()}${config.noun.slice(1)} updated successfully.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setPendingIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  }

  const errorMessage = error || familyError;
  const retryLoading = () => {
    if (!family && familyError) {
      void refresh();
      return;
    }
    setReloadKey((key) => key + 1);
  };

  const shownRecords = records;

  return (
    <>
      <PageHeading eyebrow={workspace.startsWith("event") || ["planning", "guests", "budget", "vendors", "checklist", "schedule"].includes(workspace) ? "Family events" : "Family life"} title={config.title} description={config.description} />
      {errorMessage && <ErrorNotice message={errorMessage} onRetry={retryLoading} />}
      {loading && <LoadingRecords />}
      {workspace === "planning" && <div className="mb-4 flex justify-end">{family && <AddRecordDialog config={config} onAdd={addRecord} events={events} members={members} />}</div>}
      {workspace === "reminders" && (
        <div role="tablist" aria-label="Reminder status" className="mb-5 flex w-fit rounded-lg bg-slate-100 p-1">
          {["Upcoming", "Past", "Completed"].map((view) => <button key={view} type="button" role="tab" aria-selected={reminderView === view} onClick={() => { setReminderView(view); setPage(1); }} className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${reminderView === view ? "bg-white text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{view}</button>)}
        </div>
      )}
      <SearchAndFilters
        config={config}
        options={filterOptions}
        query={query}
        setQuery={updateQuery}
        filter={filter}
        setFilter={updateFilter}
        events={events}
        eventFilter={eventFilter}
        setEventFilter={updateEventFilter}
        members={members}
        familyMemberFilter={familyMemberFilter}
        setFamilyMemberFilter={updateFamilyMemberFilter}
        showFilters={workspace !== "reminders"}
        sortOrder={sortOrder}
        setSortOrder={updateSortOrder}
        onClearFilters={workspace === "guests" ? () => {
          updateQuery("");
          updateFilter(config.filters[0]);
          updateEventFilter("");
          updateFamilyMemberFilter("");
          updateSortOrder("desc");
        } : undefined}
      />
      {!loading && !errorMessage && workspace === "guests" && (
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Total Guests", meta.summary?.total ?? meta.total],
            ["Pending", meta.summary?.byStatus?.PENDING ?? 0],
            ["Confirmed", meta.summary?.byStatus?.CONFIRMED ?? 0],
            ["Declined", meta.summary?.byStatus?.DECLINED ?? 0],
          ].map(([label, value]) => <Card key={label}><CardContent className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-xl font-semibold">{value}</p></CardContent></Card>)}
        </div>
      )}
      {!loading && !errorMessage && workspace !== "guests" && !inactive && page === 1 && meta.total <= pageSize && <SummaryStrip workspace={workspace} records={records} events={events} total={meta.total} />}
      {!errorMessage && <div className="mb-4 flex items-center justify-between">
        <p className="text-xs text-muted-foreground">{meta.total} {inactive ? "inactive records" : workspace === "members" ? "family members" : workspace === "events" ? "events" : config.noun + (meta.total === 1 ? "" : "s")}</p>
        <div className="flex items-center gap-2">
          <Button type="button" variant={inactive ? "default" : "outline"} size="sm" onClick={() => { setInactive((value) => !value); setPage(1); }}>{inactive ? "View active" : "View inactive"}</Button>
          {!inactive && family && workspace !== "planning" && <AddRecordDialog config={config} onAdd={addRecord} events={events} members={members} />}
        </div>
      </div>}
      {!loading && !errorMessage && inactive
        ? <InactiveRecords records={shownRecords} onRestore={restoreRecord} pendingIds={pendingIds} />
        : !loading && !errorMessage && workspace === "planning"
        ? <PlanningView records={shownRecords} onAction={handleRecordAction} pendingIds={pendingIds} />
        : !loading && !errorMessage && workspace === "members"
        ? <MemberCards records={shownRecords} onAction={handleRecordAction} pendingIds={pendingIds} />
        : !loading && !errorMessage && workspace === "events"
          ? <EventCards records={shownRecords} onAction={handleRecordAction} pendingIds={pendingIds} />
          : !loading && !errorMessage && workspace === "checklist"
            ? <ChecklistView records={shownRecords} onToggle={toggleRecord} onAction={handleRecordAction} pendingIds={pendingIds} />
            : !loading && !errorMessage && workspace === "schedule"
              ? <ScheduleView records={shownRecords} onAction={handleRecordAction} pendingIds={pendingIds} />
              : !loading && !errorMessage && ["guests", "budget", "vendors"].includes(workspace)
                ? <RecordTable records={shownRecords} workspace={workspace} onAction={handleRecordAction} pendingIds={pendingIds} />
                : !loading && !errorMessage && <TaskOrListView records={shownRecords} workspace={workspace} onToggle={toggleRecord} onAction={handleRecordAction} pendingIds={pendingIds} />}
      {!loading && !errorMessage && (
        <PaginationControls
          meta={meta}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={updatePageSize}
        />
      )}
      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{detailRecord?.title || activeRecord?.title || `View ${config.noun}`}</DialogTitle>
            <DialogDescription>Record details from your family workspace.</DialogDescription>
          </DialogHeader>
          {detailLoading && <p role="status" className="text-sm text-muted-foreground">Loading record details…</p>}
          {detailError && <p role="alert" className="text-sm text-destructive">{detailError}</p>}
          {detailRecord && <RecordDetails record={detailRecord} events={events} members={members} relatedRecords={relatedRecords} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setViewOpen(false)}>Close</Button>
            {detailRecord && <Button type="button" onClick={() => { setActiveRecord(detailRecord); setViewOpen(false); setEditOpen(true); }}>Edit {config.noun}</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AddRecordDialog
        config={config}
        onAdd={saveRecord}
        events={events}
        members={members}
        open={editOpen}
        onOpenChange={setEditOpen}
        initialValues={editValues}
        dialogTitle={`Edit ${config.noun}`}
        submitLabel={`Save changes`}
        hideTrigger
      />
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Move {config.noun} to inactive?</DialogTitle>
            <DialogDescription><strong>{activeRecord?.title}</strong> will be hidden from active records. You can restore it later.</DialogDescription>
          </DialogHeader>
          {deleteError && <p role="alert" className="text-sm text-destructive">{deleteError}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button type="button" variant="destructive" onClick={confirmDelete} disabled={!activeRecord || pendingIds.has(activeRecord.id)}>
              {activeRecord && pendingIds.has(activeRecord.id) ? "Moving…" : "Move to inactive"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function InactiveRecords({ records, onRestore, pendingIds }) {
  return (
    <Card>
      <div className="divide-y">
        {records.map((record) => (
          <div key={record.id} className="flex items-center gap-3 px-4 py-4 sm:px-5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{record.title}</p>
              <p className="mt-1 truncate text-xs text-muted-foreground">{[record.category, record.detail].filter(Boolean).join(" · ")}</p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => onRestore(record)} disabled={pendingIds.has(record.id)}>
              {pendingIds.has(record.id) ? "Restoring…" : "Restore"}
            </Button>
          </div>
        ))}
        {!records.length && <EmptyResults />}
      </div>
    </Card>
  );
}

function ErrorNotice({ message, onRetry }) {
  return (
    <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
      <span>{message}</span>
      <div className="flex items-center gap-3">
        <Link href="/login" className="font-medium underline underline-offset-2">Sign in</Link>
        <button type="button" onClick={onRetry} className="font-medium underline underline-offset-2">Retry</button>
      </div>
    </div>
  );
}

function LoadingRecords() {
  return <p role="status" className="mb-5 text-sm text-muted-foreground">Loading family records…</p>;
}

function TaskOrListView({ records, workspace, onToggle, onAction, pendingIds }) {
  const isShopping = workspace === "shopping";
  return (
    <Card>
      <div className="divide-y">
        {records.map((item) => (
          <div key={item.id} className="flex items-center gap-3 px-4 py-4 sm:px-5">
            {isShopping
              ? <Checkbox checked={item.status === "Purchased"} disabled={pendingIds.has(item.id)} onCheckedChange={() => onToggle(item.id)} aria-label={`Mark ${item.title} purchased`} />
              : <ToggleStatus item={item} workspace={workspace} onToggle={onToggle} disabled={pendingIds.has(item.id)} />}
            <div className="min-w-0 flex-1">
              <p className={`truncate text-sm font-medium ${item.status === "Done" || item.status === "Purchased" || item.status === "Completed" ? "text-muted-foreground line-through" : ""}`}>{item.title}</p>
              <p className="mt-1 truncate text-xs text-muted-foreground">{item.shoppingType ? `${item.shoppingType} · ` : ""}{item.category}{item.detail ? ` · ${item.detail}` : ""}</p>
              {item.description && <p className="mt-1 truncate text-xs text-muted-foreground/80">{item.description}</p>}
            </div>
            {item.date && <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex"><Clock3 className="h-3.5 w-3.5" />{formatDate(item.date, { month: "short", day: "numeric" })}</span>}
            {workspace === "tasks" && <Badge variant={item.category === "High priority" ? "warning" : "muted"} className="hidden sm:inline-flex">{item.category}</Badge>}
            {isShopping && <span className="text-xs font-medium">{formatCurrency(item.amount)}</span>}
            <RecordActions record={item} onView={() => onAction("view", item)} onEdit={() => onAction("edit", item)} onDelete={() => onAction("delete", item)} disabled={pendingIds.has(item.id)} />
          </div>
        ))}
        {!records.length && <EmptyResults />}
      </div>
    </Card>
  );
}
