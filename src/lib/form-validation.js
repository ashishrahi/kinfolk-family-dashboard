import * as yup from "yup";
import { ATTENDANCE_STATUSES } from "@/config/constants";

const currencyFields = new Set([
  "amount", "budget", "actualPrice", "estimatedBudget", "dailyFee",
  "agreedDailyFee", "purchasePrice", "paidAmount",
]);

export function isValidDateInput(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const authSchemas = {
  login: yup.object({
    email: yup.string().trim().email("Please enter a valid email address.").max(254).required("Email address is required."),
    password: yup.string().min(1, "Password is required.").max(128).required("Password is required."),
  }).noUnknown(),
  register: yup.object({
    name: yup.string().trim().min(2, "Please enter at least 2 characters.").max(100).required("Your name is required."),
    familyName: yup.string().trim().max(120).test("minimum", "Family name must be at least 2 characters.", (value) => !value || value.length >= 2).defined(),
    email: yup.string().trim().email("Please enter a valid email address.").max(254).required("Email address is required."),
    password: yup.string().min(12, "Use at least 12 characters.").max(128).required("Password is required."),
  }).noUnknown(),
};

export const familyNameSchema = yup.object({
  familyName: yup.string().trim().min(2, "Family name must be at least 2 characters.").max(120).required("Family name is required."),
}).noUnknown();

export const batchAttendanceSchema = yup.object({
  projectId: yup.string().trim().matches(/^[a-f\d]{24}$/i, "Select a valid project.").required("Project is required."),
  date: yup.string().required("Attendance date is required.").test(
    "valid-date",
    "Attendance date must be a valid date.",
    (value) => !value || isValidDateInput(value),
  ),
  statuses: yup.object().required().test("attendance-status", "Choose a valid status for each worker.", (value) => (
    Object.values(value || {}).every((status) => ATTENDANCE_STATUSES.includes(status))
  )),
}).noUnknown();

function fieldSchema(field) {
  const label = field.label || field.name;
  const required = field.required ? `${label} is required.` : undefined;
  if (field.type === "multi-select") {
    let itemSchema = yup.string().trim().min(1);
    if (field.options?.length) {
      itemSchema = itemSchema.oneOf(field.options, `Select a valid ${label.toLowerCase()}.`);
    }
    if (["eventIds"].includes(field.name)) {
      itemSchema = itemSchema.matches(/^[a-f\d]{24}$/i, "Select a valid family event.");
    }
    let schema = yup.array().of(itemSchema).max(100).default([]);
    if (field.required) schema = schema.min(1, `Select at least one ${label.toLowerCase()}.`);
    return schema.defined();
  }
  if (field.type === "checkbox") return yup.boolean().defined();
  if (field.type === "number") {
    const min = field.min ?? 0;
    const max = field.max ?? 100000000;
    const currency = currencyFields.has(field.name);
    let schema = yup.string().trim().defined().default("")
      .test("number", `${label} must be a valid number.`, (value) => (
        !value || (/^-?(?:\d+|\d*\.\d+)$/.test(value) && Number.isFinite(Number(value)))
      ))
      .test("range", `${label} must be between ${min} and ${max}.`, (value) => (
        !value || !Number.isFinite(Number(value)) || (Number(value) >= min && Number(value) <= max)
      ));
    if (currency) {
      schema = schema.test("currency", `${label} can have at most two decimal places.`, (value) => (
        !value || /^\d+(?:\.\d{1,2})?$/.test(value)
      ));
    }
    if (field.required) schema = schema.test("required", required, (value) => value !== "");
    return schema;
  }

  let schema = yup.string().trim().defined().default("");
  const maxLength = field.maxLength
    || (field.type === "textarea" ? (/notes/i.test(field.name) ? 2000 : 4000)
      : field.type === "email" ? 254
        : field.type === "tel" || /phone|mobile/i.test(field.name) ? 40
          : /address|location|venue/i.test(field.name) ? 300
            : /notes/i.test(field.name) ? 2000 : 160);
  schema = schema.max(maxLength, `${label} must be ${maxLength} characters or fewer.`);
  if (field.type === "email") {
    schema = schema.test("email", "Please enter a valid email address.", (value) => (
      !value || yup.string().email().isValidSync(value)
    ));
  }
  if (field.type === "tel" || ["phone", "mobileNumber", "detail"].includes(field.name) && /phone|mobile|contact/i.test(label)) {
    schema = schema.test("phone", "Please enter a valid phone number.", (value) => {
      if (!value) return true;
      const digits = value.replace(/\D/g, "");
      return /^\+?[\d\s().-]+$/.test(value) && digits.length >= 7 && digits.length <= 15;
    });
  }
  if (field.type === "date") {
    schema = schema.test("date", `${label} must be a valid date.`, (value) => !value || isValidDateInput(value));
  }
  if (field.type === "time") {
    schema = schema.test("time", `${label} must be a valid time.`, (value) => !value || /^([01]\d|2[0-3]):[0-5]\d$/.test(value));
  }
  if (field.type === "select" && field.options?.length) {
    const options = field.options.map((option) => Array.isArray(option) ? option[0] : option);
    schema = schema.test("enum", `Select a valid ${label.toLowerCase()}.`, (value) => !value || options.includes(value));
  }
  if (["eventIds", "familyMemberId", "assignedTo", "projectId", "staffId", "materialId"].includes(field.name)) {
    schema = schema.test("object-id", `Select a valid ${label.toLowerCase()}.`, (value) => !value || /^[a-f\d]{24}$/i.test(value));
  }
  if (field.required) {
    const minimum = ["title", "name", "category", "skill", "description"].includes(field.name) ? 2 : 1;
    schema = schema.required(required).min(minimum, `${label} must be at least ${minimum} characters.`);
  }
  return schema;
}

export function buildFormSchema(fields, { workspace = "", choices = {} } = {}) {
  const resolvedFields = fields.map((field) => (
    choices[field.name] ? { ...field, options: choices[field.name] } : field
  ));
  const shape = Object.fromEntries(resolvedFields.map((field) => [field.name, fieldSchema(field)]));
  shape.otherValue = yup.string().trim().max(120, "Please use 120 characters or fewer.").defined().default("");

  return yup.object(shape).noUnknown().test("form-rules", function validateForm(values) {
    const issue = (path, message) => this.createError({ path, message });
    for (const field of resolvedFields) {
      if (field.otherLabel && field.options?.some((option) => /^others?$/i.test(Array.isArray(option) ? option[0] : option))) {
        const selected = values?.[field.name];
        if (/^others?$/i.test(selected || "") && !values?.otherValue?.trim()) {
          return issue("otherValue", `${field.otherLabel || `Specify ${field.label.toLowerCase()}`} is required.`);
        }
        if (values?.otherValue?.length > (field.otherMaxLength || 120)) {
          return issue("otherValue", `Please use ${field.otherMaxLength || 120} characters or fewer.`);
        }
      }
    }
    if (workspace === "shopping" && values?.shoppingType === "Event" && !values.eventIds?.length) {
      return issue("eventIds", "Select at least one event for event shopping.");
    }
    const dateRanges = [
      ["date", "endDate", "End date must be on or after the start date."],
      ["startDate", "expectedCompletionDate", "Expected completion must be on or after start date."],
      ["startDate", "actualCompletionDate", "Actual completion must be on or after start date."],
    ];
    for (const [start, end, message] of dateRanges) {
      if (values?.[start] && values?.[end] && isValidDateInput(values[start]) && isValidDateInput(values[end]) && values[end] < values[start]) {
        return issue(end, message);
      }
    }
    if (values?.arrivalTime && values?.departureTime && values.departureTime <= values.arrivalTime) {
      return issue("departureTime", "Departure time must be after arrival time.");
    }
    if (values?.startTime && values?.endTime && values.endTime <= values.startTime) {
      return issue("endTime", "End time must be after the start time.");
    }
    const numericValue = (value) => value === "" || value === undefined ? null : Number(value);
    if (numericValue(values?.quantityUsed) !== null && numericValue(values?.quantityPurchased) !== null
      && numericValue(values.quantityUsed) > numericValue(values.quantityPurchased)) {
      return issue("quantityUsed", "Quantity used cannot exceed quantity purchased.");
    }
    if (numericValue(values?.paidAmount) !== null && numericValue(values?.amount) !== null
      && numericValue(values.paidAmount) > numericValue(values.amount)) {
      return issue("paidAmount", "Amount paid cannot exceed the total amount.");
    }
    if (workspace === "purchases" && numericValue(values?.paidAmount) !== null
      && numericValue(values?.quantityPurchased) !== null && numericValue(values?.purchasePrice) !== null
      && numericValue(values.paidAmount) > numericValue(values.quantityPurchased) * numericValue(values.purchasePrice) + 0.009) {
      return issue("paidAmount", "Amount paid cannot exceed the purchase total.");
    }
    return true;
  });
}

export async function validateForm(schema, values) {
  try {
    return { values: await schema.validate(values, { abortEarly: false, stripUnknown: true }), errors: {} };
  } catch (error) {
    if (!error.inner) throw error;
    const errors = {};
    for (const issue of error.inner) {
      if (issue.path && !errors[issue.path]) errors[issue.path] = issue.message;
    }
    return { values: null, errors };
  }
}
