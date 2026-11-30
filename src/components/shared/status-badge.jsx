import { Badge } from "@/components/ui/badge";

const statusVariants = {
  confirmed: "success",
  paid: "success",
  done: "success",
  completed: "success",
  purchased: "success",
  planning: "default",
  "in progress": "default",
  partial: "warning",
  pending: "warning",
  "to do": "muted",
  "to buy": "muted",
  upcoming: "default",
  declined: "danger",
  draft: "muted",
};

export function StatusBadge({ children }) {
  const label = String(children || "Planned");
  return <Badge variant={statusVariants[label.toLowerCase()] || "muted"}>{label}</Badge>;
}
