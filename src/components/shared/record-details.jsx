"use client";

import { formatCurrency, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

function detailLabel(key) {
  const labels = {
    dateOfBirth: "Date of birth",
    eventType: "Event type",
    startDate: "Start date",
    endDate: "End date",
    dueDate: "Due date",
    rsvpStatus: "RSVP status",
    paymentStatus: "Payment status",
    numberOfAttendees: "Attendees",
    estimatedPrice: "Estimated price",
    actualPrice: "Actual price",
    assignedTo: "Assigned to",
    familyMemberId: "Family member",
    eventIds: "Family events",
    eventId: "Family event",
    relatedEvent: "Related event",
    responsiblePerson: "Responsible person",
    isCompleted: "Completed",
    startTime: "Start time",
    endTime: "End time",
  };
  return labels[key] || key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`).replace(/^./, (letter) => letter.toUpperCase());
}

export function RecordDetails({ record, events, members, relatedRecords }) {
  const raw = record?.raw || {};
  const fields = Object.entries(raw).filter(([key, value]) => (
    !["_id", "familyId", "createdAt", "updatedAt", "createdBy", "__v"].includes(key)
    && value !== undefined && value !== null && value !== ""
    && !(Array.isArray(value) && value.length === 0)
  ));
  const relationshipName = (id, list) => {
    const related = list.find((item) => item.id === String(id));
    if (!related) return "Related record";
    return [
      related.name || related.title,
      related.date && formatDate(related.date, { month: "short", day: "numeric", year: "numeric" }),
      related.location,
    ].filter(Boolean).join(" · ");
  };
  const valueFor = (key, value) => {
    if (key === "eventIds") {
      return (
        <div className="flex flex-wrap gap-1">
          {value.map((eventId) => (
            <Badge key={String(eventId)} variant="secondary">{relationshipName(eventId, events).split(" · ")[0]}</Badge>
          ))}
        </div>
      );
    }
    if (["eventId", "relatedEvent"].includes(key)) return relationshipName(value, events);
    if (key === "assignedTo") return relationshipName(value, members);
    if (key === "familyMemberId") return value?.name || "Not Assigned";
    if (value instanceof Date || ["date", "dateOfBirth", "startDate", "endDate", "dueDate"].includes(key)) {
      return formatDate(value, { month: "long", day: "numeric", year: "numeric" });
    }
    if (key === "budget" || key === "amount" || key === "estimatedPrice" || key === "actualPrice") return formatCurrency(value);
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (typeof value === "string" && /^[A-Z][A-Z_]+$/.test(value)) return value.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
    return String(value);
  };
  const relatedLabels = {
    functions: "Functions",
    guests: "Guests",
    vendors: "Vendors",
    expenses: "Expenses",
    checklist: "Checklist",
    schedule: "Schedule",
    tasks: "Tasks",
    reminders: "Reminders",
    shopping: "Shopping items",
  };
  return (
    <div className="space-y-5">
      <dl className="grid gap-4 sm:grid-cols-2">
        {fields.map(([key, value]) => (
          <div key={key} className="min-w-0 rounded-lg bg-muted/40 px-3 py-2.5">
            <dt className="text-xs font-medium text-muted-foreground">{detailLabel(key)}</dt>
            <dd className="mt-1 break-words text-sm">{valueFor(key, value)}</dd>
          </div>
        ))}
      </dl>
      {relatedRecords && (
        <section>
          <h3 className="mb-3 text-sm font-semibold">Related records</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {Object.entries(relatedLabels).map(([key, label]) => (
              <div key={key} className="rounded-lg border px-3 py-2.5">
                <h4 className="text-xs font-medium text-muted-foreground">{label} ({relatedRecords[key].length})</h4>
                {relatedRecords[key].length
                  ? <ul className="mt-2 space-y-1 text-sm">{relatedRecords[key].map((item) => (
                    <li key={item._id}>{item.name || item.title}{item.status && ` · ${item.status}`}{item.rsvpStatus && ` · ${item.rsvpStatus}`}{item.paymentStatus && ` · ${item.paymentStatus}`}</li>
                  ))}</ul>
                  : <p className="mt-2 text-sm text-muted-foreground">None</p>}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
