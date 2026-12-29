export const USER_ROLES = Object.freeze(["OWNER", "MEMBER"]);
export const EVENT_TYPES = Object.freeze([
  "MARRIAGE",
  "ENGAGEMENT",
  "BIRTHDAY",
  "ANNIVERSARY",
  "FESTIVAL",
  "HOUSEWARMING",
  "FAMILY_GATHERING",
  "OTHER",
]);
export const EVENT_STATUSES = Object.freeze(["DRAFT", "PLANNING", "CONFIRMED", "COMPLETED", "CANCELLED"]);
export const RSVP_STATUSES = Object.freeze(["PENDING", "CONFIRMED", "DECLINED"]);
export const PAYMENT_STATUSES = Object.freeze(["PENDING", "PARTIAL", "PAID"]);
export const VENDOR_CATEGORIES = Object.freeze([
  "CATERING", "DECORATION", "PHOTOGRAPHY", "VENUE", "MAKEUP", "MUSIC", "TRANSPORT", "OTHER",
]);
export const TASK_PRIORITIES = Object.freeze(["LOW", "MEDIUM", "HIGH", "URGENT"]);
export const TASK_STATUSES = Object.freeze(["TODO", "IN_PROGRESS", "COMPLETED"]);
export const SHOPPING_STATUSES = Object.freeze(["PENDING", "PURCHASED"]);
export const SHOPPING_TYPES = Object.freeze(["DAILY", "WEEKLY", "MONTHLY", "HOUSEHOLD", "EVENT"]);
export const REMINDER_STATUSES = Object.freeze(["UPCOMING", "COMPLETED"]);
export const ATTENDANCE_STATUSES = Object.freeze(["PRESENT", "ABSENT", "HALF_DAY", "LEAVE"]);
export const AUTH_COOKIE_NAME = "family_session";
export const AUTH_SESSION_SECONDS = 60 * 60 * 24 * 7;
