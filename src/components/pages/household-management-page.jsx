"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useFamily } from "@/components/layout/family-context";
import { PageHeading } from "@/components/shared/page-heading";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { householdRequest, fetchProjectAssignments, dateInputValue, idOf } from "@/lib/household-api";
import { formatCurrency, formatDate } from "@/lib/utils";
import { notifyToast } from "@/lib/toast-events";
import { CalendarDays, Clock3, MapPin, Phone, Plus, RefreshCw, Save, Search, UserRound, WalletCards, Wrench, X } from "lucide-react";
import { batchAttendanceSchema, buildFormSchema, validateForm } from "@/lib/form-validation";
import { ATTENDANCE_STATUSES } from "@/config/constants";
import { calculatePurchaseTotal, purchaseTotalCost } from "@/lib/material-pricing";
import {
  assignedStaffFromProjectAssignments, changeAttendanceProject, isStaffAssignedToProject,
} from "@/lib/attendance-assignment";

const resourceForSection = {
  projects: "projects",
  staff: "staff",
  attendance: "attendance",
  materials: "materials",
  expenses: "expenses",
};

const sections = [
  ["overview", "Overview"],
  ["workers", "Workers"],
  ["attendance", "Attendance"],
  ["materials", "Materials"],
  ["expenses", "Expenses"],
  ["payments", "Payments"],
  ["activity", "Activity / Work Progress"],
];

const options = {
  projectCategory: ["Painting", "Plumbing", "Electrical Repair", "House Cleaning", "Furniture Repair", "Renovation", "Other"],
  projectStatus: ["PLANNED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"],
  paymentType: ["DAILY", "MONTHLY", "FIXED_PROJECT"],
  staffStatus: ["ACTIVE", "INACTIVE"],
  assignmentStatus: ["ACTIVE", "COMPLETED", "INACTIVE"],
  attendanceStatus: ATTENDANCE_STATUSES,
  expenseCategory: ["LABOUR", "MATERIALS", "TRANSPORTATION", "EQUIPMENT", "CONTRACTOR", "OTHER"],
  paymentStatus: ["PENDING", "PARTIAL", "PAID"],
  unit: ["Litre", "Kg", "Piece", "Box", "Bag", "Metre", "Other"],
};

export function fieldsFor(resource, context) {
  const projectField = context.projectId
    ? [{ name: "projectId", label: "Project", type: "hidden", value: context.projectId }]
    : [{ name: "projectId", label: "Project", type: "select", required: true, options: context.projects.map((project) => [idOf(project), project.name]) }];
  const staffField = [{ name: "staffId", label: "Staff member", type: "select", required: true, options: context.staff.map((person) => [idOf(person), `${person.name} · ${person.skill}`]) }];
  const materialField = [{ name: "materialId", label: "Material", type: "select", required: true, options: context.materials.map((item) => [idOf(item), `${item.name} (${item.unit})`]) }];
  const sets = {
    projects: [
      { name: "name", label: "Project name", required: true },
      { name: "category", label: "Work category", type: "select", required: true, options: options.projectCategory.map((item) => [item, item]) },
      { name: "description", label: "Description", type: "textarea" },
      { name: "location", label: "Location / room / area" },
      { name: "startDate", label: "Start date", type: "date", required: true },
      { name: "expectedCompletionDate", label: "Expected completion", type: "date" },
      { name: "actualCompletionDate", label: "Actual completion", type: "date" },
      { name: "status", label: "Status", type: "select", options: options.projectStatus.map((item) => [item, label(item)]) },
      { name: "estimatedBudget", label: "Estimated budget", type: "number", min: 0 },
      { name: "notes", label: "Notes", type: "textarea" },
    ],
    staff: [
      { name: "name", label: "Name", required: true },
      { name: "mobileNumber", label: "Mobile number", type: "tel", required: true },
      { name: "skill", label: "Work type / skill", required: true },
      { name: "dailyFee", label: "Default daily fee", type: "number", min: 0 },
      { name: "paymentType", label: "Payment type", type: "select", options: options.paymentType.map((item) => [item, label(item)]) },
      { name: "joiningDate", label: "Joining date", type: "date" },
      { name: "status", label: "Status", type: "select", options: options.staffStatus.map((item) => [item, label(item)]) },
      { name: "notes", label: "Notes", type: "textarea" },
    ],
    assignments: [
      ...projectField, ...staffField,
      { name: "agreedDailyFee", label: "Agreed daily fee", type: "number", min: 0, required: true },
      { name: "assignmentDate", label: "Assignment date", type: "date", required: true },
      { name: "role", label: "Work role" },
      { name: "status", label: "Assignment status", type: "select", options: options.assignmentStatus.map((item) => [item, label(item)]) },
    ],
    attendance: [
      ...projectField, ...staffField,
      { name: "date", label: "Attendance date", type: "date", required: true },
      { name: "status", label: "Status", type: "select", required: true, options: options.attendanceStatus.map((item) => [item, label(item)]) },
      { name: "arrivalTime", label: "Arrival time", type: "time" },
      { name: "departureTime", label: "Departure time", type: "time" },
      { name: "notes", label: "Notes", type: "textarea" },
    ],
    materials: [
      { name: "name", label: "Material name", required: true },
      { name: "category", label: "Category", required: true },
      { name: "unit", label: "Unit", type: "select", required: true, options: options.unit.map((item) => [item, item]) },
      { name: "tracksStock", label: "Track stock", type: "checkbox" },
      { name: "currentStock", label: "Current stock", type: "number", min: 0 },
      { name: "minimumStock", label: "Minimum stock", type: "number", min: 0 },
      { name: "notes", label: "Notes", type: "textarea" },
    ],
    purchases: [
      ...projectField, ...materialField,
      { name: "quantityPurchased", label: "Quantity purchased", type: "number", min: 0.001, required: true },
      { name: "purchasePrice", label: "Unit price (₹)", type: "number", min: 0, required: true },
      { name: "purchaseDate", label: "Purchase date", type: "date", required: true },
      { name: "paymentStatus", label: "Payment status", type: "select", options: options.paymentStatus.map((item) => [item, label(item)]) },
      { name: "paidAmount", label: "Amount paid", type: "number", min: 0 },
      { name: "paymentMethod", label: "Payment method" },
      { name: "paidBy", label: "Paid by" },
      { name: "vendor", label: "Vendor / shop" },
      { name: "receiptReference", label: "Invoice / receipt reference" },
      { name: "quantityUsed", label: "Quantity used", type: "number", min: 0 },
      { name: "notes", label: "Notes", type: "textarea" },
    ],
    expenses: [
      ...projectField,
      { name: "category", label: "Category", type: "select", required: true, options: options.expenseCategory.map((item) => [item, label(item)]) },
      { name: "description", label: "Description", required: true },
      { name: "amount", label: "Amount", type: "number", min: 0.01, required: true },
      { name: "date", label: "Date", type: "date", required: true },
      { name: "paymentStatus", label: "Payment status", type: "select", options: options.paymentStatus.map((item) => [item, label(item)]) },
      { name: "paidAmount", label: "Amount paid", type: "number", min: 0 },
      { name: "paidBy", label: "Paid by" },
      { name: "paymentMethod", label: "Payment method" },
      { name: "receiptReference", label: "Receipt reference" },
      { name: "notes", label: "Notes", type: "textarea" },
    ],
    payments: [
      ...projectField, ...staffField,
      { name: "paymentDate", label: "Payment date", type: "date", required: true },
      { name: "amount", label: "Amount", type: "number", min: 0.01, required: true },
      { name: "paymentMethod", label: "Payment method" },
      { name: "paymentPeriod", label: "Payment period" },
      { name: "reference", label: "Reference" },
      { name: "isAdvance", label: "Record as advance", type: "checkbox" },
      { name: "notes", label: "Notes", type: "textarea" },
    ],
    activity: [
      ...projectField,
      { name: "description", label: "Progress update", type: "textarea", required: true },
      { name: "progress", label: "Project progress (%)", type: "number", min: 0, max: 100 },
      { name: "date", label: "Date", type: "date", required: true },
    ],
  };
  return sets[resource] || [];
}

function label(value = "") {
  return value.toLowerCase().split("_").map((word) => word[0]?.toUpperCase() + word.slice(1)).join(" ");
}

function recordTitle(resource, record) {
  return record.name || record.title || record.description || record.staffId?.name
    || record.materialId?.name || record.category || "Household record";
}

function recordSubtitle(resource, record) {
  if (resource === "projects") return `${label(record.status)} · ${record.location || record.category}`;
  if (resource === "staff") return `${record.skill} · ${record.mobileNumber}`;
  if (resource === "assignments") return `${record.staffId?.name || "Staff"} · ${formatCurrency(record.agreedDailyFee)} / day`;
  if (resource === "attendance") return `${record.staffId?.name || "Staff"} · ${formatDate(record.date)} · ${label(record.status)} · ${formatCurrency(record.dailyFeeSnapshot)}`;
  if (resource === "materials") return `${record.category} · ${record.unit}${record.tracksStock ? ` · Stock ${record.currentStock}${record.minimumStock !== undefined ? ` · Minimum ${record.minimumStock}` : ""}` : ""}`;
  if (resource === "purchases") {
    const total = purchaseTotalCost(record);
    const unitPrice = Number.isFinite(record.purchasePrice) && record.purchasePrice >= 0
      ? formatCurrency(record.purchasePrice) : "Not recorded";
    return [
      record.materialId?.name || "Material",
      `${record.quantityPurchased}${record.materialId?.unit ? ` ${record.materialId.unit}` : ""}`,
      `Unit price ${unitPrice}`,
      `Total cost ${total === null ? "Not recorded" : formatCurrency(total)}`,
      `Project ${record.projectId?.name || "Not recorded"}`,
      formatDate(record.purchaseDate),
    ].join(" · ");
  }
  if (resource === "expenses") return `${label(record.category)} · ${formatDate(record.date)} · ${formatCurrency(record.amount)} · ${label(record.paymentStatus)}`;
  if (resource === "payments") return `${record.staffId?.name || "Staff"} · ${formatDate(record.paymentDate)} · ${formatCurrency(record.amount)}${record.isAdvance ? " · Advance" : ""}`;
  return `${formatDate(record.date)}${record.progress !== undefined ? ` · ${record.progress}% progress` : ""}`;
}

function recordFields(record) {
  return Object.entries(record || {}).filter(([key, value]) => (
    !["_id", "familyId", "__v", "createdAt", "updatedAt", "deactivatedAt", "deactivatedBy", "isActive", "normalizedMobile", "createdBy", "correctedBy"].includes(key)
    && value !== undefined && value !== null && typeof value !== "object"
  ));
}

function EntityDialog({ open, onOpenChange, resource, record, context, onSave }) {
  const fields = useMemo(() => fieldsFor(resource, context), [resource, context]);
  const [values, setValues] = useState({});
  const [projectAssignments, setProjectAssignments] = useState([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(false);
  const [assignmentLoadError, setAssignmentLoadError] = useState("");
  const [assignmentRetry, setAssignmentRetry] = useState(0);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const purchaseTotal = resource === "purchases"
    ? calculatePurchaseTotal(values.quantityPurchased, values.purchasePrice) : null;
  const selectedProjectId = resource === "attendance"
    ? idOf(values.projectId || context.projectId)
    : "";
  const assignedStaff = useMemo(
    () => assignedStaffFromProjectAssignments(projectAssignments, selectedProjectId),
    [projectAssignments, selectedProjectId],
  );
  const formFields = useMemo(() => fields.map((field) => (
    resource === "attendance" && field.name === "staffId"
      ? {
        ...field,
        disabled: !selectedProjectId || assignmentsLoading || Boolean(assignmentLoadError),
        options: assignedStaff.map((person) => [idOf(person), `${person.name} · ${person.skill}`]),
      }
      : resource === "purchases" && field.name === "purchasePrice" && record && record.purchasePrice == null
        ? { ...field, required: false }
      : field
  )), [assignmentLoadError, assignmentsLoading, assignedStaff, fields, record, resource, selectedProjectId]);
  const schema = useMemo(() => buildFormSchema(formFields, { workspace: resource }), [formFields, resource]);

  useEffect(() => {
    if (!open || resource !== "attendance" || !context.familyId || !selectedProjectId) {
      setProjectAssignments([]);
      setAssignmentsLoading(false);
      setAssignmentLoadError("");
      return undefined;
    }

    const controller = new AbortController();
    setProjectAssignments([]);
    setAssignmentsLoading(true);
    setAssignmentLoadError("");
    fetchProjectAssignments(context.familyId, selectedProjectId, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setProjectAssignments(result);
      })
      .catch((loadError) => {
        if (!controller.signal.aborted && loadError.name !== "AbortError") {
          setAssignmentLoadError(loadError.message || "Unable to load project staff assignments.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setAssignmentsLoading(false);
      });
    return () => controller.abort();
  }, [assignmentRetry, context.familyId, open, resource, selectedProjectId]);

  useEffect(() => {
    if (!open) return;
    const defaults = {};
    for (const field of fields) {
      const current = record?.[field.name];
      defaults[field.name] = field.type === "hidden"
        ? field.value
        : field.type === "date" ? dateInputValue(current)
          : field.type === "select" ? idOf(current)
            : field.type === "checkbox" ? Boolean(current)
              : current === undefined || current === null ? "" : String(current);
    }
    if (!record) {
      for (const field of fields) {
        if (field.type === "date" && field.required) defaults[field.name] = new Date().toISOString().slice(0, 10);
        if (field.name === "status") defaults[field.name] = field.options?.[0]?.[0] || "";
        if (field.name === "paymentStatus") defaults[field.name] = "PENDING";
        if (field.name === "quantityUsed") defaults[field.name] = "0";
        if (field.name === "paidAmount") defaults[field.name] = "0";
        if (field.name === "tracksStock" || field.name === "isAdvance") defaults[field.name] = false;
      }
    }
    setValues(defaults);
    setFieldErrors({});
    setError("");
  }, [fields, open, record]);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setFieldErrors({});
    const formValues = { ...values };
    for (const field of fields) {
      if (field.type === "hidden") {
        formValues[field.name] = field.value;
      }
      if (field.type === "checkbox") formValues[field.name] = Boolean(values[field.name]);
    }
    const validation = await validateForm(schema, formValues);
    if (resource === "attendance" && !isStaffAssignedToProject(validation.values?.staffId || values.staffId, assignedStaff)) {
      setFieldErrors({
        ...validation.errors,
        staffId: selectedProjectId
          ? "Select a staff member assigned to this project."
          : "Select a project before choosing a staff member.",
      });
      return;
    }
    if (Object.keys(validation.errors).length) {
      setFieldErrors(validation.errors);
      return;
    }
    const body = {};
    for (const field of fields) {
      const value = validation.values[field.name];
      if (field.type === "hidden") body[field.name] = field.value;
      else if (field.type === "checkbox") body[field.name] = Boolean(value);
      else if (value !== "") body[field.name] = field.type === "number" ? Number(value) : value;
    }
    try {
      setSaving(true);
      await onSave(body);
      onOpenChange(false);
    } catch (saveError) {
      setError(saveError.message || "Unable to save this record.");
    } finally {
      setSaving(false);
    }
  }

  function updateField(field, event) {
    const value = field.type === "checkbox" ? event.target.checked : event.target.value;
    if (resource === "attendance" && field.name === "projectId") {
      setValues((current) => changeAttendanceProject(current, value));
      setProjectAssignments([]);
      setAssignmentsLoading(Boolean(value));
      setAssignmentLoadError("");
      setFieldErrors((current) => ({ ...current, projectId: undefined, staffId: undefined }));
      return;
    }
    setValues((current) => ({ ...current, [field.name]: value }));
    setFieldErrors((current) => ({ ...current, [field.name]: undefined }));
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{record ? `Edit ${label(resource)}` : `Add ${label(resource)}`}</DialogTitle>
          <DialogDescription>Enter the household work details below.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {formFields.filter((field) => field.type !== "hidden").map((field) => (
              <label key={field.name} htmlFor={`household-field-${field.name}`} className={`space-y-1.5 text-xs font-medium ${field.type === "textarea" ? "sm:col-span-2" : ""}`}>
                <span className="flex items-center gap-1.5">
                  {field.type === "date" ? <CalendarDays aria-hidden="true" className="h-3.5 w-3.5 text-muted-foreground" />
                    : field.type === "time" ? <Clock3 aria-hidden="true" className="h-3.5 w-3.5 text-muted-foreground" />
                      : field.type === "tel" ? <Phone aria-hidden="true" className="h-3.5 w-3.5 text-muted-foreground" />
                        : field.type === "number" ? <WalletCards aria-hidden="true" className="h-3.5 w-3.5 text-muted-foreground" />
                          : /location|room|area/i.test(field.label) ? <MapPin aria-hidden="true" className="h-3.5 w-3.5 text-muted-foreground" />
                            : /name|staff|material/i.test(field.label) ? <UserRound aria-hidden="true" className="h-3.5 w-3.5 text-muted-foreground" />
                              : null}
                  {field.label}{field.required && <span aria-hidden="true" className="text-destructive">*</span>}
                </span>
                {field.type === "textarea" ? (
                  <textarea id={`household-field-${field.name}`} aria-invalid={Boolean(fieldErrors[field.name])} aria-describedby={fieldErrors[field.name] ? `household-error-${field.name}` : undefined} value={values[field.name] || ""} onChange={(event) => updateField(field, event)} rows={3} className={`w-full rounded-lg border bg-white px-3 py-2 text-sm font-normal outline-none focus:ring-2 focus:ring-ring ${fieldErrors[field.name] ? "border-destructive" : ""}`} />
                ) : field.type === "select" ? (
                  <select id={`household-field-${field.name}`} required={field.required} disabled={field.disabled} aria-invalid={Boolean(fieldErrors[field.name])} aria-describedby={fieldErrors[field.name] ? `household-error-${field.name}` : undefined} value={values[field.name] || ""} onChange={(event) => updateField(field, event)} className={`h-10 w-full rounded-lg border bg-white px-3 text-sm font-normal outline-none focus:ring-2 focus:ring-ring ${fieldErrors[field.name] ? "border-destructive" : ""}`}>
                    <option value="">Select {field.label.toLowerCase()}</option>
                    {field.options?.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                  </select>
                ) : field.type === "checkbox" ? (
                  <span className={`flex h-10 items-center gap-2 rounded-lg border bg-white px-3 text-sm font-normal ${fieldErrors[field.name] ? "border-destructive" : ""}`}>
                    <input type="checkbox" checked={Boolean(values[field.name])} onChange={(event) => updateField(field, event)} />
                    Enabled
                  </span>
                ) : (
                  <Input
                    id={`household-field-${field.name}`}
                    type={field.type || "text"}
                    min={field.min}
                    max={field.max}
                    step={["quantityPurchased", "quantityUsed", "currentStock", "minimumStock"].includes(field.name) ? "any" : field.type === "number" ? "0.01" : undefined}
                    required={field.required}
                    aria-invalid={Boolean(fieldErrors[field.name])}
                    aria-describedby={fieldErrors[field.name] ? `household-error-${field.name}` : undefined}
                    value={values[field.name] || ""}
                    onChange={(event) => updateField(field, event)}
                    className={fieldErrors[field.name] ? "border-destructive" : undefined}
                  />
                )}
                {fieldErrors[field.name] && <span id={`household-error-${field.name}`} className="block text-xs font-normal text-destructive">{fieldErrors[field.name]}</span>}
                {resource === "attendance" && field.name === "staffId" && (
                  assignmentsLoading ? <span role="status" className="block text-xs font-normal text-muted-foreground">Loading staff assigned to this project…</span>
                    : assignmentLoadError ? (
                      <span role="alert" className="flex items-center justify-between gap-2 text-xs font-normal text-destructive">
                        Could not load assigned staff: {assignmentLoadError} <button type="button" onClick={() => setAssignmentRetry((retry) => retry + 1)} className="inline-flex items-center gap-1 font-medium underline underline-offset-2"><RefreshCw aria-hidden="true" className="h-3 w-3" />Retry</button>
                      </span>
                    )
                      : selectedProjectId && !assignedStaff.length ? (
                        <span className="block text-xs font-normal text-muted-foreground">
                          No active staff are assigned to this project.{" "}
                          <Link className="font-medium text-primary underline underline-offset-2" href={`/household/projects/${selectedProjectId}/workers`}>Assign workers</Link>
                        </span>
                      )
                        : !selectedProjectId ? <span className="block text-xs font-normal text-muted-foreground">Select a project to see its assigned staff.</span>
                          : null
                )}
              </label>
            ))}
          </div>
          {resource === "purchases" && (
            <div className="rounded-lg border bg-muted/30 px-3 py-2.5" aria-live="polite">
              <p className="text-xs font-medium text-muted-foreground">Total cost (₹)</p>
              <p className="mt-1 text-sm font-semibold">
                {purchaseTotal === null ? "Enter a positive quantity and unit price to calculate." : formatCurrency(purchaseTotal)}
              </p>
            </div>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}><X aria-hidden="true" className="h-4 w-4" />Cancel</Button>
            <Button type="submit" disabled={saving || (resource === "attendance" && (assignmentsLoading || Boolean(assignmentLoadError)))}><Save aria-hidden="true" className="h-4 w-4" />{saving ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function BatchAttendanceDialog({ open, onOpenChange, familyId, initialProjectId, projects, onSaved }) {
  const [projectId, setProjectId] = useState(initialProjectId || "");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [assignments, setAssignments] = useState([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(false);
  const [assignmentLoadError, setAssignmentLoadError] = useState("");
  const [assignmentRetry, setAssignmentRetry] = useState(0);
  const [statuses, setStatuses] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialProjectId) setProjectId(initialProjectId);
  }, [initialProjectId]);
  useEffect(() => {
    if (!open || !projectId || !familyId) {
      setAssignments([]);
      setStatuses({});
      setAssignmentsLoading(false);
      setAssignmentLoadError("");
      return;
    }
    const controller = new AbortController();
    setAssignments([]);
    setStatuses({});
    setAssignmentsLoading(true);
    setAssignmentLoadError("");
    fetchProjectAssignments(familyId, projectId, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setAssignments(result);
        setStatuses(Object.fromEntries(result.map((item) => [idOf(item.staffId), "PRESENT"])));
      })
      .catch((loadError) => {
        if (!controller.signal.aborted && loadError.name !== "AbortError") {
          setAssignmentLoadError(loadError.message || "Unable to load project staff assignments.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setAssignmentsLoading(false);
      });
    return () => controller.abort();
  }, [assignmentRetry, familyId, open, projectId]);

  function changeProject(nextProjectId) {
    setProjectId(nextProjectId);
    setAssignments([]);
    setStatuses({});
    setAssignmentLoadError("");
    setAssignmentsLoading(Boolean(nextProjectId));
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    setFieldErrors({});
    if (!assignments.length) {
      setError("Assign at least one active worker before recording attendance.");
      return;
    }
    const validation = await validateForm(batchAttendanceSchema, { projectId, date, statuses });
    if (Object.keys(validation.errors).length) {
      setFieldErrors(validation.errors);
      return;
    }
    setSaving(true);
    try {
      const entries = assignments.map((assignment) => ({
        projectId: validation.values.projectId,
        staffId: idOf(assignment.staffId),
        date: validation.values.date,
        status: validation.values.statuses[idOf(assignment.staffId)] || "PRESENT",
      }));
      await householdRequest("/api/household/attendance/bulk", { familyId, method: "POST", body: entries });
      await onSaved();
      notifyToast("success", "Attendance saved successfully.");
      onOpenChange(false);
    } catch (saveError) {
      setError(saveError.message || "Unable to save attendance.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Record daily attendance</DialogTitle><DialogDescription>Record attendance for every assigned worker in one step.</DialogDescription></DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          {!initialProjectId && (
            <label className="block space-y-1.5 text-xs font-medium">Project
              <select value={projectId} onChange={(event) => changeProject(event.target.value)} required aria-invalid={Boolean(fieldErrors.projectId)} aria-describedby={fieldErrors.projectId ? "batch-project-error" : undefined} className={`mt-1 h-10 w-full rounded-lg border bg-white px-3 text-sm font-normal ${fieldErrors.projectId ? "border-destructive" : ""}`}>
                <option value="">Select project</option>
                {projects.map((project) => <option key={idOf(project)} value={idOf(project)}>{project.name}</option>)}
              </select>
              {fieldErrors.projectId && <span id="batch-project-error" className="block text-xs font-normal text-destructive">{fieldErrors.projectId}</span>}
            </label>
          )}
          <label className="block space-y-1.5 text-xs font-medium">Attendance date
            <Input required type="date" value={date} onChange={(event) => setDate(event.target.value)} aria-invalid={Boolean(fieldErrors.date)} aria-describedby={fieldErrors.date ? "batch-date-error" : undefined} className={fieldErrors.date ? "border-destructive" : undefined} />
            {fieldErrors.date && <span id="batch-date-error" className="block text-xs font-normal text-destructive">{fieldErrors.date}</span>}
          </label>
          <div role="group" aria-label="Attendance status by worker" aria-describedby={fieldErrors.statuses ? "batch-status-error" : undefined} className="max-h-64 divide-y overflow-y-auto rounded-lg border">
            {assignmentsLoading && <p role="status" className="p-4 text-sm text-muted-foreground">Loading assigned workers…</p>}
            {!assignmentsLoading && assignmentLoadError && (
              <p role="alert" className="flex items-center justify-between gap-3 p-4 text-sm text-destructive">
                Unable to load project workers: {assignmentLoadError}
                <button type="button" onClick={() => setAssignmentRetry((retry) => retry + 1)} aria-label="Retry loading project workers" title="Retry loading project workers" className="rounded p-1 hover:bg-muted">
                  <RefreshCw aria-hidden="true" className="h-4 w-4" />
                </button>
              </p>
            )}
            {assignments.map((assignment) => (
              <label key={idOf(assignment.staffId)} className="flex items-center justify-between gap-3 p-3 text-sm">
                <span className="min-w-0"><span className="block truncate font-medium">{assignment.staffId?.name}</span><span className="text-xs text-muted-foreground">{formatCurrency(assignment.agreedDailyFee)} / day</span></span>
                <select value={statuses[idOf(assignment.staffId)] || "PRESENT"} onChange={(event) => setStatuses((state) => ({ ...state, [idOf(assignment.staffId)]: event.target.value }))} className="h-9 rounded-md border bg-white px-2 text-xs">
                  {options.attendanceStatus.map((status) => <option key={status} value={status}>{label(status)}</option>)}
                </select>
              </label>
            ))}
            {!assignmentsLoading && !assignmentLoadError && projectId && !assignments.length && (
              <p className="p-4 text-sm text-muted-foreground">
                No active workers are assigned to this project.{" "}
                <Link className="font-medium text-primary underline underline-offset-2" href={`/household/projects/${projectId}/workers`}>Assign workers</Link>
              </p>
            )}
          </div>
          {fieldErrors.statuses && <p id="batch-status-error" className="text-xs text-destructive">{fieldErrors.statuses}</p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter><Button type="button" variant="outline" onClick={() => onOpenChange(false)}><X aria-hidden="true" className="h-4 w-4" />Cancel</Button><Button type="submit" disabled={saving || assignmentsLoading || Boolean(assignmentLoadError) || !assignments.length}><Save aria-hidden="true" className="h-4 w-4" />{saving ? "Saving…" : "Save attendance"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Metric({ label: title, value, note }) {
  return <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">{title}</p><p className="mt-2 text-xl font-semibold">{value}</p>{note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}</CardContent></Card>;
}

export function HouseholdManagementPage({ section = "overview", projectId, tab = "overview" }) {
  const { family, loading: familyLoading, error: familyError } = useFamily();
  const familyId = family?.id || family?._id;
  const isProjectDetail = Boolean(projectId);
  const resource = isProjectDetail
    ? ({ workers: "assignments", attendance: "attendance", materials: "purchases", expenses: "expenses", payments: "payments", activity: "activity" }[tab] || "projects")
    : resourceForSection[section];
  const [records, setRecords] = useState([]);
  const [purchaseRecords, setPurchaseRecords] = useState([]);
  const [purchaseMeta, setPurchaseMeta] = useState(null);
  const [projects, setProjects] = useState([]);
  const [staff, setStaff] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [dashboard, setDashboard] = useState(null);
  const [projectSummary, setProjectSummary] = useState(null);
  const [projectRecord, setProjectRecord] = useState(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [purchasePage, setPurchasePage] = useState(1);
  const [meta, setMeta] = useState(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [filterProject, setFilterProject] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [staffStatus, setStaffStatus] = useState("ACTIVE");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [formResource, setFormResource] = useState("");
  const [editing, setEditing] = useState(null);
  const [batchOpen, setBatchOpen] = useState(false);

  const context = useMemo(() => ({
    familyId,
    projectId: projectId || "",
    projects,
    staff: staff.filter((person) => person.status === "ACTIVE"),
    materials,
  }), [familyId, materials, projectId, projects, staff]);

  const loadSupportingData = useCallback(async (signal) => {
    if (!familyId) return;
    const [projectResult, staffResult, materialResult] = await Promise.all([
      householdRequest("/api/household/projects", { familyId, query: { limit: "100" }, signal }),
      householdRequest("/api/household/staff", { familyId, query: { limit: "100" }, signal }),
      householdRequest("/api/household/materials", { familyId, query: { limit: "100" }, signal }),
    ]);
    if (signal?.aborted) return;
    setProjects(projectResult.data);
    setStaff(staffResult.data);
    setMaterials(materialResult.data);
  }, [familyId]);

  const load = useCallback(async (signal) => {
    if (!familyId) return;
    setLoading(true);
    setError("");
    const query = {
      limit: "20", page: String(page),
      ...(showInactive ? { inactive: "true" } : {}),
      ...(section === "staff" && staffStatus && !showInactive ? { status: staffStatus } : {}),
      ...(search ? { search } : {}),
      ...(isProjectDetail ? { projectId } : filterProject ? { projectId: filterProject } : {}),
    };
    try {
      const supportPromise = !projects.length || !staff.length || !materials.length ? loadSupportingData(signal) : Promise.resolve();
      const requests = [];
      if (isProjectDetail) {
        requests.push(householdRequest(`/api/household/projects/${projectId}/summary`, {
          familyId, query: { ...(from ? { from } : {}), ...(to ? { to } : {}) },
          signal,
        }).then((result) => { if (!signal?.aborted) setProjectSummary(result.data); }));
      } else if (section === "overview" || section === "reports") {
        requests.push(householdRequest("/api/household/dashboard", {
          familyId, query: {
            ...(from ? { from } : {}), ...(to ? { to } : {}),
            ...(filterProject ? { projectId: filterProject } : {}),
          }, signal,
        }).then((result) => { if (!signal?.aborted) setDashboard(result.data); }));
      }
      if (resource) {
        requests.push(householdRequest(`/api/household/${resource}`, { familyId, query, signal })
          .then((result) => {
            if (!signal?.aborted) {
              setRecords(result.data);
              setMeta(result.meta);
            }
          }));
      } else {
        setRecords([]);
      }
      if (!isProjectDetail && section === "materials") {
        requests.push(householdRequest("/api/household/purchases", {
          familyId,
          query: {
            limit: "20", page: String(purchasePage),
            ...(showInactive ? { inactive: "true" } : {}),
          },
          signal,
        }).then((result) => {
          if (!signal?.aborted) {
            setPurchaseRecords(result.data);
            setPurchaseMeta(result.meta);
          }
        }));
      } else {
        setPurchaseRecords([]);
        setPurchaseMeta(null);
      }
      await Promise.all([supportPromise, ...requests]);
      if (signal?.aborted) return;
      if (isProjectDetail) {
        const projectResult = await householdRequest(`/api/household/projects/${projectId}`, { familyId, signal });
        if (!signal?.aborted) setProjectRecord(projectResult.data);
      }
    } catch (loadError) {
      if (signal?.aborted) return;
      setError(loadError.message || "Unable to load household records.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [familyId, filterProject, from, isProjectDetail, loadSupportingData, page, projectId, projects.length, purchasePage, resource, search, section, showInactive, staff.length, materials.length, staffStatus, to]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);
  useEffect(() => { setPage(1); setPurchasePage(1); }, [search, filterProject, from, to, staffStatus, showInactive]);

  function openForm(resourceName, record = null) {
    setFormResource(resourceName);
    setEditing(record);
    setFormOpen(true);
  }

  async function saveRecord(values) {
    const id = editing?._id;
    const path = `/api/household/${formResource}${id ? `/${idOf(id)}` : ""}`;
    await householdRequest(path, { familyId, method: id ? "PATCH" : "POST", body: values });
    if (formResource === "payments" && !id) notifyToast("success", "Payment recorded successfully.");
    else if (formResource === "attendance" && !id) notifyToast("success", "Attendance saved successfully.");
    else if (formResource === "purchases" && !id) notifyToast("success", "Material purchased successfully.");
    else notifyToast("success", `${label(formResource)} ${id ? "updated" : "created"} successfully.`);
    await load();
  }

  async function deactivate(resourceName, record) {
    if (!window.confirm(`Move this ${label(resourceName).toLowerCase()} to inactive records?`)) return;
    try {
      await householdRequest(`/api/household/${resourceName}/${idOf(record)}`, { familyId, method: "DELETE" });
      notifyToast("success", `${label(resourceName)} deactivated successfully.`);
      await load();
    } catch (removeError) {
      setError(removeError.message || "Unable to deactivate this record.");
    }
  }

  async function restoreRecord(resourceName, record) {
    try {
      await householdRequest(`/api/household/${resourceName}/${idOf(record)}`, { familyId, method: "POST" });
      notifyToast("success", `${label(resourceName)} restored successfully.`);
      await load();
    } catch (restoreError) {
      setError(restoreError.message || "Unable to restore this record.");
    }
  }

  const title = isProjectDetail ? projectRecord?.name || "Work project" : ({
    overview: "Household Management",
    projects: "Work Projects",
    staff: "Staff Members",
    attendance: "Attendance",
    materials: "Materials & Inventory",
    expenses: "Expenses & Payments",
    reports: "Household Reports",
  }[section] || "Household Management");
  const actionResource = isProjectDetail
    ? ({ workers: "assignments", attendance: "attendance", materials: "purchases", expenses: "expenses", payments: "payments", activity: "activity" }[tab])
    : resource;
  const headingAction = isProjectDetail
    ? tab === "attendance"
      ? <Button onClick={() => setBatchOpen(true)}><Plus className="h-4 w-4" />Record attendance</Button>
      : tab === "overview"
        ? <Button variant="outline" onClick={() => openForm("projects", projectRecord)}>Edit project</Button>
        : <Button onClick={() => openForm(actionResource)}><Plus className="h-4 w-4" />Add {label(actionResource || "")}</Button>
    : section === "materials"
      ? <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => openForm("purchases")}><Plus className="h-4 w-4" />Add Purchase</Button><Button onClick={() => openForm("materials")}><Plus className="h-4 w-4" />Add Material</Button></div>
    : actionResource && !["overview", "reports"].includes(section)
      ? <Button onClick={() => openForm(actionResource)}><Plus className="h-4 w-4" />Add {label(actionResource)}</Button>
      : section === "overview" || section === "reports"
        ? <Button onClick={() => openForm("projects")}><Plus className="h-4 w-4" />New project</Button>
        : null;

  if (familyLoading) return <p className="text-sm text-muted-foreground">Loading your family…</p>;
  if (familyError) return <Card><CardContent className="p-6 text-sm text-destructive">{familyError}</CardContent></Card>;
  if (!familyId) return <Card><CardContent className="p-6 text-sm text-muted-foreground">Select a family to manage household work.</CardContent></Card>;

  return (
    <div className="space-y-6">
      <PageHeading
        eyebrow={isProjectDetail ? `Work project · ${label(projectRecord?.category || "")}` : "Household Management"}
        title={title}
        description={isProjectDetail ? projectRecord?.location || "Manage project work, attendance, materials, and payments." : "Plan household work and keep staff, inventory, and costs in one place."}
        action={headingAction}
      />

      {isProjectDetail && (
        <nav className="flex gap-2 overflow-x-auto border-b pb-2" aria-label="Project sections">
          {sections.map(([key, name]) => (
            <Link key={key} href={key === "overview" ? `/household/projects/${projectId}` : `/household/projects/${projectId}/${key}`} className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm ${tab === key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}>{name}</Link>
          ))}
        </nav>
      )}

      {!isProjectDetail && (section === "overview" || section === "reports") && (
        <div className="flex flex-col gap-3 sm:flex-row">
          {section === "reports" && <>
            <label className="space-y-1 text-xs font-medium">From<Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
            <label className="space-y-1 text-xs font-medium">To<Input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
          </>}
          <label className="space-y-1 text-xs font-medium">Project filter
            <select value={filterProject} onChange={(event) => setFilterProject(event.target.value)} className="h-10 min-w-48 rounded-lg border bg-white px-3 text-sm font-normal">
              <option value="">All projects</option>{projects.map((project) => <option key={idOf(project)} value={idOf(project)}>{project.name}</option>)}
            </select>
          </label>
        </div>
      )}

      {error && <Card><CardContent className="p-4 text-sm text-destructive" role="alert">{error}</CardContent></Card>}
      {loading && <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Loading household information…</CardContent></Card>}

      {!loading && !error && !isProjectDetail && (section === "overview" || section === "reports") && dashboard && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Metric label="Total projects" value={dashboard.totalProjects} />
          <Metric label="Active projects" value={dashboard.activeProjects} />
          <Metric label="Completed projects" value={dashboard.completedProjects} />
          <Metric label="Total workers" value={dashboard.totalWorkers} />
          <Metric label="Today's attendance" value={dashboard.todaysAttendance} />
          <Metric
            label="Material expenses"
            value={dashboard.materialExpenses === null
              ? dashboard.materialPurchases ? "Price not recorded" : "No purchases"
              : formatCurrency(dashboard.materialExpenses)}
            note={dashboard.unpricedMaterialPurchases ? `${dashboard.unpricedMaterialPurchases} purchase${dashboard.unpricedMaterialPurchases === 1 ? "" : "s"} excluded: no stored price.` : undefined}
          />
          <Metric label="Total labour cost" value={formatCurrency(dashboard.labourCost)} />
          <Metric label="Total project expenses" value={formatCurrency(dashboard.totalProjectExpenses)} />
          <Metric label="Total amount paid" value={formatCurrency(dashboard.totalAmountPaid)} />
          <Metric label="Outstanding amount" value={formatCurrency(dashboard.outstandingAmount)} />
        </div>
      )}

      {!loading && isProjectDetail && projectSummary && tab === "overview" && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Metric label="Estimated budget" value={formatCurrency(projectSummary.totals.budget)} />
            <Metric label="Labour payable" value={formatCurrency(projectSummary.totals.labour)} />
            <Metric
              label="Materials purchased"
              value={projectSummary.totals.materials === null
                ? projectSummary.purchases.length ? "Price not recorded" : "No purchases"
                : formatCurrency(projectSummary.totals.materials)}
              note={projectSummary.totals.unpricedMaterialPurchases ? `${projectSummary.totals.unpricedMaterialPurchases} purchase${projectSummary.totals.unpricedMaterialPurchases === 1 ? "" : "s"} excluded: no stored price.` : undefined}
            />
            <Metric
              label="Actual project expense"
              value={formatCurrency(projectSummary.totals.total)}
              note={projectSummary.totals.unpricedMaterialPurchases ? "Excludes material purchases with no stored price." : undefined}
            />
            <Metric label="Outstanding" value={formatCurrency(projectSummary.totals.outstanding)} />
          </div>
          <Card><CardContent className="p-5">
            <div className="flex items-center justify-between gap-3"><h2 className="text-sm font-semibold">Project progress</h2><span className="text-sm font-semibold text-primary">{projectSummary.totals.progress}%</span></div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${projectSummary.totals.progress}%` }} /></div>
            <p className="mt-3 text-xs text-muted-foreground">Budget remaining · {formatCurrency(projectSummary.totals.budget - projectSummary.totals.total)}</p>
          </CardContent></Card>
          <RecordsList title="Worker payable summary" resource="assignments" records={projectSummary.workers} onEdit={(item) => openForm("assignments", item)} onDelete={(item) => deactivate("assignments", item)} />
          <RecordsList title="Material costs" resource="purchases" records={projectSummary.purchases} onEdit={(item) => openForm("purchases", item)} onDelete={(item) => deactivate("purchases", item)} />
          <RecordsList title="Recent work progress" resource="activity" records={projectSummary.activity.slice(0, 5)} onEdit={(item) => openForm("activity", item)} onDelete={(item) => deactivate("activity", item)} />
        </>
      )}

      {!loading && !isProjectDetail && section === "overview" && (
        <RecordsList title="Recent work projects" resource="projects" records={projects.slice(0, 6)} onEdit={(item) => openForm("projects", item)} onDelete={(item) => deactivate("projects", item)} />
      )}

      {!loading && isProjectDetail && projectSummary && tab !== "overview" && (
        <RecordsList
          title={sections.find(([key]) => key === tab)?.[1] || "Project records"}
          resource={resource}
          records={tab === "workers" ? projectSummary.workers : projectSummary[resource] || []}
          onEdit={(item) => openForm(resource, item)}
          onDelete={(item) => deactivate(resource, item)}
          emptyAction={() => tab === "attendance" ? setBatchOpen(true) : openForm(actionResource)}
        />
      )}

      {!loading && !isProjectDetail && !["overview", "reports"].includes(section) && (
        <Card>
          <CardContent className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${title.toLowerCase()}…`} className="bg-white pl-9" /></div>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <input type="checkbox" checked={showInactive} onChange={(event) => setShowInactive(event.target.checked)} />
                Show inactive
              </label>
              {section === "staff" && <select aria-label="Filter staff status" value={staffStatus} onChange={(event) => setStaffStatus(event.target.value)} className="h-10 rounded-lg border bg-white px-3 text-sm text-muted-foreground">
                <option value="ACTIVE">Active staff</option>
                <option value="INACTIVE">Inactive staff</option>
                <option value="ALL">All staff statuses</option>
              </select>}
              {section === "attendance" && <Button variant="outline" onClick={() => setBatchOpen(true)}><Plus className="h-4 w-4" />Bulk attendance</Button>}
              {section === "expenses" && <Button variant="outline" onClick={() => openForm("payments")}><Plus className="h-4 w-4" />Staff payment</Button>}
            </div>
            <RecordsList resource={resource} records={records} onEdit={(item) => openForm(resource, item)} onDelete={(item) => deactivate(resource, item)} onRestore={(item) => restoreRecord(resource, item)} inactive={showInactive} />
            {meta?.totalPages > 1 && <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>Page {meta.page} of {meta.totalPages} · {meta.total} records</span>
              <div className="flex gap-2"><Button variant="outline" size="sm" disabled={!meta.hasPrevPage} onClick={() => setPage((value) => value - 1)}>Previous</Button><Button variant="outline" size="sm" disabled={!meta.hasNextPage} onClick={() => setPage((value) => value + 1)}>Next</Button></div>
            </div>}
            {section === "materials" && (
              <>
                <RecordsList
                  title="Purchase history · unit price and total cost"
                  resource="purchases"
                  records={purchaseRecords}
                  onEdit={(item) => openForm("purchases", item)}
                  onDelete={(item) => deactivate("purchases", item)}
                  onRestore={(item) => restoreRecord("purchases", item)}
                  inactive={showInactive}
                  emptyAction={() => openForm("purchases")}
                />
                {purchaseMeta?.totalPages > 1 && <div className="flex items-center justify-between text-sm text-muted-foreground">
                  <span>Purchase page {purchaseMeta.page} of {purchaseMeta.totalPages} · {purchaseMeta.total} records</span>
                  <div className="flex gap-2"><Button variant="outline" size="sm" disabled={!purchaseMeta.hasPrevPage} onClick={() => setPurchasePage((value) => value - 1)}>Previous</Button><Button variant="outline" size="sm" disabled={!purchaseMeta.hasNextPage} onClick={() => setPurchasePage((value) => value + 1)}>Next</Button></div>
                </div>}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {!loading && !isProjectDetail && section === "reports" && (
        <RecordsList title="Projects in report" resource="projects" records={projects.filter((item) => !filterProject || idOf(item) === filterProject)} onEdit={(item) => openForm("projects", item)} onDelete={(item) => deactivate("projects", item)} />
      )}

      {!loading && !records.length && resource && !isProjectDetail && section !== "overview" && section !== "reports" && (
        <Card><CardContent className="flex flex-col items-center p-8 text-center"><Wrench className="mb-3 h-8 w-8 text-muted-foreground" /><p className="font-medium">No records yet</p><p className="mt-1 text-sm text-muted-foreground">Add the first record to get started.</p></CardContent></Card>
      )}

      {formResource && <EntityDialog open={formOpen} onOpenChange={setFormOpen} resource={formResource} record={editing} context={context} onSave={saveRecord} />}
      <BatchAttendanceDialog open={batchOpen} onOpenChange={setBatchOpen} familyId={familyId} initialProjectId={projectId} projects={projects} onSaved={load} />
    </div>
  );
}

function RecordsList({ title, resource, records, onEdit, onDelete, onRestore, inactive = false, emptyAction }) {
  const [viewing, setViewing] = useState(null);
  return (
    <Card>
      {title && <div className="border-b px-4 py-3"><h2 className="text-sm font-semibold">{title}</h2></div>}
      <div className="divide-y">
        {records.map((record) => (
          <div key={idOf(record)} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
            <div className="min-w-0 flex-1">
              {resource === "projects" ? <Link href={`/household/projects/${idOf(record)}`} className="truncate text-sm font-semibold text-primary hover:underline">{recordTitle(resource, record)}</Link> : <p className="truncate text-sm font-semibold">{recordTitle(resource, record)}</p>}
              <p className="mt-1 text-xs text-muted-foreground">{recordSubtitle(resource, record)}</p>
              {resource === "assignments" && record.payable !== undefined && <p className="mt-1 text-xs">Payable {formatCurrency(record.payable)} · Paid {formatCurrency(record.paid)} · Outstanding {formatCurrency(record.outstanding)}</p>}
              {resource === "expenses" && record.paidAmount !== undefined && <p className="mt-1 text-xs text-muted-foreground">Paid {formatCurrency(record.paidAmount)} · Remaining {formatCurrency(record.amount - record.paidAmount)}</p>}
              {resource === "purchases" && record.quantityUsed !== undefined && <p className="mt-1 text-xs text-muted-foreground">Used {record.quantityUsed} · Remaining {record.quantityPurchased - record.quantityUsed}</p>}
            </div>
            <div className="flex shrink-0 gap-2">
              <Button variant="outline" size="sm" onClick={() => setViewing(record)}>View</Button>
              {!inactive && <><Button variant="outline" size="sm" onClick={() => onEdit(record)}>Edit</Button><Button variant="ghost" size="sm" onClick={() => onDelete(record)}>Deactivate</Button></>}
              {inactive && <Button variant="outline" size="sm" onClick={() => onRestore?.(record)}>Restore</Button>}
            </div>
          </div>
        ))}
        {!records.length && <div className="p-8 text-center text-sm text-muted-foreground">
          <p>Nothing here yet.</p>{emptyAction && <Button className="mt-3" size="sm" onClick={emptyAction}><Plus className="h-4 w-4" />Add record</Button>}
        </div>}
      </div>
      <Dialog open={Boolean(viewing)} onOpenChange={(open) => { if (!open) setViewing(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{recordTitle(resource, viewing || {})}</DialogTitle><DialogDescription>{recordSubtitle(resource, viewing || {})}</DialogDescription></DialogHeader>
          <dl className="grid gap-3 sm:grid-cols-2">
            {recordFields(viewing).map(([key, value]) => {
              const isDate = key.toLowerCase().includes("date") || key === "date";
              const isMoney = /amount|fee|price|budget/i.test(key);
              const text = isDate ? formatDate(value) : isMoney ? formatCurrency(value) : String(value);
              return <div key={key} className="min-w-0"><dt className="text-xs text-muted-foreground">{label(key)}</dt><dd className="mt-1 break-words text-sm font-medium">{text}</dd></div>;
            })}
          </dl>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
