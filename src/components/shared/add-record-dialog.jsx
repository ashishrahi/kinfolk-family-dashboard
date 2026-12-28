"use client";

import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const recordSchema = z.object({
  title: z.string().trim().min(2, "Please enter at least 2 characters."),
  category: z.string(),
  date: z.string(),
  detail: z.string(),
  phone: z.string(),
  amount: z.string(),
  budget: z.string(),
  actualPrice: z.string(),
  eventIds: z.array(z.string()),
  familyMemberId: z.string(),
  assignedTo: z.string(),
  quantity: z.string(),
  time: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  endDate: z.string(),
  description: z.string(),
  email: z.string(),
  gender: z.string(),
  notes: z.string(),
  status: z.string(),
  paidBy: z.string(),
  address: z.string(),
  otherValue: z.string().trim().max(120, "Please use 120 characters or fewer."),
});

export function AddRecordDialog({
  config, onAdd, events = [], members = [], triggerLabel = config.action,
  triggerClassName, children, open: controlledOpen, onOpenChange,
  initialValues, dialogTitle, submitLabel, hideTrigger = false,
}) {
  const [localOpen, setLocalOpen] = useState(false);
  const open = controlledOpen ?? localOpen;
  const setOpen = onOpenChange || setLocalOpen;
  const [submitError, setSubmitError] = useState(null);
  const hasShoppingTypeField = config.fields.some((field) => field.name === "shoppingType");
  const schema = recordSchema.superRefine((values, context) => {
    for (const field of config.fields.filter((item) => item.type === "multi-select" && item.required)) {
      if (!values[field.name]?.length) {
        context.addIssue({ code: "custom", path: [field.name], message: `Select at least one ${field.label.toLowerCase()}.` });
      }
    }
    if (hasShoppingTypeField && values.shoppingType === "Event" && !values.eventIds.length) {
      context.addIssue({ code: "custom", path: ["eventIds"], message: "Select at least one event for event shopping." });
    }
    for (const field of config.fields.filter((item) => item.required && item.options?.some((option) => /^others?$/i.test(option)))) {
      if (/^others?$/i.test(values[field.name] || "") && !values.otherValue) {
        context.addIssue({ code: "custom", path: ["otherValue"], message: `${field.otherLabel || `Specify ${field.label.toLowerCase()}`} is required.` });
      }
    }
    for (const field of config.fields.filter((item) => item.options?.some((option) => /^others?$/i.test(option)))) {
      if (values.otherValue.length > (field.otherMaxLength || 120)) {
        context.addIssue({ code: "custom", path: ["otherValue"], message: `Please use ${field.otherMaxLength || 120} characters or fewer.` });
      }
    }
    for (const field of config.fields.filter((item) => item.type === "email")) {
      if (values[field.name] && !z.string().email().safeParse(values[field.name]).success) {
        context.addIssue({ code: "custom", path: [field.name], message: "Please enter a valid email address." });
      }
    }
  });
  const { register, handleSubmit, reset, control, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      title: "", category: "", shoppingType: "Daily", date: "", detail: "", phone: "", amount: "",
      budget: "", actualPrice: "", eventIds: [], familyMemberId: "", assignedTo: "", quantity: "",
      time: "", startTime: "", endTime: "", endDate: "", description: "",
      email: "", gender: "", notes: "", status: "", paidBy: "", address: "",
      otherValue: "",
    },
  });
  const shoppingType = useWatch({ control, name: "shoppingType" });
  const selectedEventIds = useWatch({ control, name: "eventIds" }) || [];
  useEffect(() => {
    if (open) reset(initialValues);
  }, [open, initialValues, reset]);

  const fields = config.fields.filter((field) => (
    field.name !== "title"
    && !(hasShoppingTypeField && field.name === "eventIds" && shoppingType !== "Event")
  ));
  async function submit(values) {
    setSubmitError(null);
    try {
      await onAdd(values);
      reset();
      setOpen(false);
    } catch (error) {
      setSubmitError(error.message || "Unable to save this record.");
    }
  }

  const existingEventAssociation = Boolean(initialValues?.eventIds?.length);
  const hasNoRequiredEvent = config.fields.some((field) => field.name === "eventIds" && field.required)
    && events.length === 0 && !existingEventAssociation;
  const hasNoShoppingEvent = hasShoppingTypeField && shoppingType === "Event"
    && events.length === 0 && !existingEventAssociation;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!hideTrigger && <DialogTrigger asChild>
        <Button className={triggerClassName}>{children || <><Plus className="h-4 w-4" />{triggerLabel}</>}</Button>
      </DialogTrigger>}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{dialogTitle || triggerLabel}</DialogTitle>
          <DialogDescription>{dialogTitle ? "Update the fields below. Unchanged details will be preserved." : "Add the details below. You can always update them later."}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="space-y-4">
          {config.fields.filter((field) => field.name === "title").map((field) => (
            <FormField key={field.name} field={field} register={register} control={control} setValue={setValue} error={errors[field.name]?.message} />
          ))}
          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map((field) => <FormField key={field.name} field={field} register={register} control={control} setValue={setValue} error={errors[field.name]?.message} otherError={errors.otherValue?.message} events={events} members={members} selectedEventIds={selectedEventIds} />)}
          </div>
          {(hasNoRequiredEvent || hasNoShoppingEvent) && <p role="status" className="text-sm text-muted-foreground">Create an event before adding this record.</p>}
          {submitError && <p role="alert" className="text-sm text-destructive">{submitError}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={isSubmitting || hasNoRequiredEvent || hasNoShoppingEvent}>{isSubmitting ? "Saving…" : (submitLabel || `Save ${config.noun}`)}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function FormField({ field, register, control, setValue, error, otherError, events, members, selectedEventIds }) {
  const options = field.name === "eventIds"
    ? events.map((item) => ({ value: item.id, label: item.name }))
    : ["assignedTo", "familyMemberId"].includes(field.name)
      ? members.map((item) => ({ value: item.id, label: item.name }))
      : (field.options || []).map((option) => ({ value: option, label: option }));
  const selectedValue = useWatch({ control, name: field.name });
  const hasOtherOption = options.some((option) => /^others?$/i.test(option.value));
  const isOtherSelected = hasOtherOption && /^others?$/i.test(selectedValue || "");
  const customRegistration = register("otherValue");
  const selectRegistration = field.type === "select" ? register(field.name, {
    onChange: (event) => {
      if (!/^others?$/i.test(event.target.value)) {
        setValue("otherValue", "", { shouldValidate: true });
      }
    },
  }) : undefined;
  const selectedEvents = field.name === "eventIds"
    ? options.filter((option) => selectedEventIds.includes(option.value))
    : [];
  function toggleEvent(eventId, checked) {
    const next = checked
      ? [...new Set([...selectedEventIds, eventId])]
      : selectedEventIds.filter((selectedId) => selectedId !== eventId);
    setValue("eventIds", next, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
  }
  return (
    <div className="block min-w-0 space-y-1.5">
      {field.type === "multi-select"
        ? <p id={`field-label-${field.name}`} className="text-xs font-medium">{field.label}</p>
        : <label htmlFor={`field-${field.name}`} className="text-xs font-medium">{field.label}</label>}
      {field.type === "textarea" ? (
        <textarea id={`field-${field.name}`} {...register(field.name)} required={field.required} placeholder={field.placeholder} rows={3} className="w-full resize-y rounded-lg border bg-white px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring" />
      ) : field.type === "multi-select" ? (
        <div role="group" aria-labelledby={`field-label-${field.name}`} aria-describedby={error ? `error-${field.name}` : undefined} className="space-y-2">
          <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border bg-white p-2">
            {options.map((option) => (
              <label key={option.value} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted/50">
                <Checkbox
                  checked={selectedEventIds.includes(option.value)}
                  onCheckedChange={(checked) => toggleEvent(option.value, checked === true)}
                  aria-label={option.label}
                  aria-invalid={Boolean(error)}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
          {selectedEventIds.some((id) => !options.some((option) => option.value === id)) && (
            <p className="text-xs text-muted-foreground">Existing associations with inactive events are preserved.</p>
          )}
          {selectedEvents.length > 0 && (
            <div className="flex flex-wrap gap-1.5" aria-label="Selected events">
              {selectedEvents.map((event) => (
                <Badge key={event.value} variant="secondary" className="gap-1">
                  {event.label}
                  <button type="button" aria-label={`Remove ${event.label}`} onClick={() => toggleEvent(event.value, false)}>
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
            </div>
          )}
        </div>
      ) : field.type === "select" ? (
        <select id={`field-${field.name}`} {...selectRegistration} required={field.required} className="h-10 w-full rounded-lg border bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-ring">
          <option value="">Select {field.label.toLowerCase()}</option>
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      ) : (
        <Input id={`field-${field.name}`} {...register(field.name)} required={field.required} type={field.type || "text"} placeholder={field.placeholder} />
      )}
      {isOtherSelected && (
        <div className="space-y-1.5 pt-1">
          <label htmlFor="field-other-value" className="text-xs font-medium">{field.otherLabel || `Specify ${field.label.toLowerCase()}`}</label>
          <Input
            id="field-other-value"
            {...customRegistration}
            required={field.required}
            maxLength={field.otherMaxLength || 120}
            placeholder={field.otherLabel || `Specify ${field.label.toLowerCase()}`}
            aria-invalid={Boolean(otherError)}
          />
          {otherError && <span className="block text-xs text-destructive">{otherError}</span>}
        </div>
      )}
      {error && <span id={`error-${field.name}`} className="block text-xs text-destructive">{error}</span>}
    </div>
  );
}
