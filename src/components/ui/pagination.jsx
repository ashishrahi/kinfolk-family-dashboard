import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Pagination({ className, ...props }) {
  return <nav role="navigation" aria-label="pagination" className={cn(className)} {...props} />;
}

export function PaginationContent({ className, ...props }) {
  return <ul className={cn("flex flex-row items-center gap-1", className)} {...props} />;
}

export function PaginationItem({ className, ...props }) {
  return <li className={cn(className)} {...props} />;
}

export function PaginationLink({ isActive, className, ...props }) {
  return (
    <Button
      type="button"
      variant={isActive ? "outline" : "ghost"}
      size="icon-sm"
      aria-current={isActive ? "page" : undefined}
      className={cn("h-8 min-w-8 px-2", className)}
      {...props}
    />
  );
}

export function PaginationPrevious({ disabled, ...props }) {
  return (
    <Button type="button" variant="ghost" size="sm" aria-label="Go to previous page" disabled={disabled} {...props}>
      <ChevronLeft aria-hidden="true" className="h-4 w-4" />
      <span className="hidden sm:inline">Previous</span>
    </Button>
  );
}

export function PaginationNext({ disabled, ...props }) {
  return (
    <Button type="button" variant="ghost" size="sm" aria-label="Go to next page" disabled={disabled} {...props}>
      <span className="hidden sm:inline">Next</span>
      <ChevronRight aria-hidden="true" className="h-4 w-4" />
    </Button>
  );
}

export function PaginationEllipsis() {
  return (
    <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center">
      <MoreHorizontal className="h-4 w-4" />
      <span className="sr-only">More pages</span>
    </span>
  );
}
