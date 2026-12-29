"use client";

import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { CalendarDays, Clock3, ListChecks, Mail, MapPin, Phone, Plus, Save, UserRound, WalletCards, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { notifyToast } from "@/lib/toast-events";
import { buildFormSchema } from "@/lib/form-validation";

const defaultRecordValues = {
  title: "", category: "", shoppingType: "Daily", date: "", detail: "", phone: "", amount: "",
  budget: "", actualPrice: "", eventIds: [], familyMemberId: "", assignedTo: "", quantity: "",
  time: "", startTime: "", endTime: "", endDate: "", description: "",
  email: "", gender: "", notes: "", status: "", paidBy: "", address: "",
  otherValue: "",
};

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
  const choices = useMemo(() => ({
    eventIds: [...new Set([...events.map((item) => item.id), ...(initialValues?.eventIds || [])])],
    familyMemberId: [...new Set([...members.map((item) => item.id), initialValues?.familyMemberId].filter(Boolean))],
    assignedTo: [...new Set([...members.map((item) => item.id), initialValues?.assignedTo].filter(Boolean))],
  }), [events, initialValues, members]);
  const schema = useMemo(() => buildFormSchema(config.fields, {
    workspace: config.noun === "shopping item" ? "shopping" : "",
    choices,
  }), [choices, config.fields, config.noun]);
  const { register, handleSubmit, reset, control, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: yupResolver(schema),
    defaultValues: defaultRecordValues,
  });
  const shoppingType = useWatch({ control, name: "shoppingType" });
  const selectedEventIds = useWatch({ control, name: "eventIds" }) || [];
  useEffect(() => {
    if (open) reset(initialValues ? { ...defaultRecordValues, ...initialValues } : defaultRecordValues);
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

  function reportValidationErrors(validationErrors) {
    const firstError = Object.values(validationErrors).find((fieldError) => fieldError?.message);
    notifyToast("error", "Please check the form", firstError?.message || "Correct the highlighted fields and try again.");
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
        <form onSubmit={handleSubmit(submit, reportValidationErrors)} noValidate className="space-y-4">
          {config.fields.filter((field) => field.name === "title").map((field) => (
            <FormField key={field.name} field={field} register={register} control={control} setValue={setValue} error={errors[field.name]?.message} />
          ))}
          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map((field) => <FormField key={field.name} field={field} register={register} control={control} setValue={setValue} error={errors[field.name]?.message} otherError={errors.otherValue?.message} events={events} members={members} selectedEventIds={selectedEventIds} />)}
          </div>
          {(hasNoRequiredEvent || hasNoShoppingEvent) && <p role="status" className="text-sm text-muted-foreground">Create an event before adding this record.</p>}
          {submitError && <p role="alert" className="text-sm text-destructive">{submitError}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}><X aria-hidden="true" className="h-4 w-4" />Cancel</Button>
            <Button type="submit" disabled={isSubmitting || hasNoRequiredEvent || hasNoShoppingEvent}><Save aria-hidden="true" className="h-4 w-4" />{isSubmitting ? "Saving…" : (submitLabel || `Save ${config.noun}`)}</Button>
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
  const FieldIcon = field.type === "date" ? CalendarDays
    : field.type === "time" ? Clock3
      : field.type === "multi-select" ? ListChecks
        : field.type === "email" ? Mail
          : ["phone", "detail"].includes(field.name) && /phone|contact/i.test(field.label) ? Phone
            : ["amount", "budget", "actualPrice"].includes(field.name) ? WalletCards
              : ["location", "address"].includes(field.name) || /location|venue/i.test(field.label) ? MapPin
                : ["title", "familyMemberId", "assignedTo"].includes(field.name) ? UserRound
                  : null;
  return (
    <div className="block min-w-0 space-y-1.5">
      {field.type === "multi-select"
        ? <p id={`field-label-${field.name}`} className="flex items-center gap-1.5 text-xs font-medium">{FieldIcon && <FieldIcon aria-hidden="true" className="h-3.5 w-3.5 text-muted-foreground" />}{field.label}{field.required && <span className="text-destructive" aria-hidden="true">*</span>}</p>
        : <label htmlFor={`field-${field.name}`} className="flex items-center gap-1.5 text-xs font-medium">{FieldIcon && <FieldIcon aria-hidden="true" className="h-3.5 w-3.5 text-muted-foreground" />}{field.label}{field.required && <span className="text-destructive" aria-hidden="true">*</span>}</label>}
      {field.type === "textarea" ? (
        <textarea id={`field-${field.name}`} {...register(field.name)} aria-invalid={Boolean(error)} aria-describedby={error ? `error-${field.name}` : undefined} required={field.required} placeholder={field.placeholder} rows={3} className={`w-full resize-y rounded-lg border bg-white px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring ${error ? "border-destructive" : ""}`} />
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
                  aria-describedby={error ? `error-${field.name}` : undefined}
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
                  <button type="button" aria-label={`Remove ${event.label}`} title={`Remove ${event.label}`} onClick={() => toggleEvent(event.value, false)}>
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
            </div>
          )}
        </div>
      ) : field.type === "select" ? (
        <select id={`field-${field.name}`} {...selectRegistration} required={field.required} aria-invalid={Boolean(error)} aria-describedby={error ? `error-${field.name}` : undefined} className={`h-10 w-full rounded-lg border bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-ring ${error ? "border-destructive" : ""}`}>
          <option value="">Select {field.label.toLowerCase()}</option>
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      ) : (
        <Input id={`field-${field.name}`} {...register(field.name)} required={field.required} aria-invalid={Boolean(error)} aria-describedby={error ? `error-${field.name}` : undefined} type={field.type || "text"} placeholder={field.placeholder} className={error ? "border-destructive" : undefined} />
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
            aria-describedby={otherError ? "error-otherValue" : undefined}
            className={otherError ? "border-destructive" : undefined}
          />
          {otherError && <span id="error-otherValue" className="block text-xs text-destructive">{otherError}</span>}
        </div>
      )}
      {error && <span id={`error-${field.name}`} className="block text-xs text-destructive">{error}</span>}
    </div>
  );
}
