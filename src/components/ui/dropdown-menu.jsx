"use client";

import * as DropdownPrimitive from "@radix-ui/react-dropdown-menu";
import { Check, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export const DropdownMenu = DropdownPrimitive.Root;
export const DropdownMenuTrigger = DropdownPrimitive.Trigger;
export const DropdownMenuGroup = DropdownPrimitive.Group;
export const DropdownMenuPortal = DropdownPrimitive.Portal;

export function DropdownMenuContent({ className, sideOffset = 6, ...props }) {
  return <DropdownPrimitive.Portal><DropdownPrimitive.Content sideOffset={sideOffset} className={cn("z-50 min-w-44 overflow-hidden rounded-xl border bg-white p-1.5 text-sm shadow-lg", className)} {...props} /></DropdownPrimitive.Portal>;
}
export function DropdownMenuItem({ className, inset, ...props }) {
  return <DropdownPrimitive.Item className={cn("relative flex cursor-default select-none items-center gap-2 rounded-md px-2.5 py-2 outline-none transition-colors focus:bg-muted data-[disabled]:pointer-events-none data-[disabled]:opacity-50", inset && "pl-8", className)} {...props} />;
}
export function DropdownMenuLabel({ className, ...props }) {
  return <DropdownPrimitive.Label className={cn("px-2.5 py-2 text-xs font-medium text-muted-foreground", className)} {...props} />;
}
export function DropdownMenuSeparator({ className, ...props }) {
  return <DropdownPrimitive.Separator className={cn("-mx-1.5 my-1 h-px bg-border", className)} {...props} />;
}
export function DropdownMenuCheckboxItem({ className, children, checked, ...props }) {
  return <DropdownPrimitive.CheckboxItem checked={checked} className={cn("relative flex cursor-default select-none items-center rounded-md py-2 pl-8 pr-2 outline-none focus:bg-muted", className)} {...props}><span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center"><DropdownPrimitive.ItemIndicator><Check className="h-4 w-4" /></DropdownPrimitive.ItemIndicator></span>{children}</DropdownPrimitive.CheckboxItem>;
}
export function DropdownMenuSubTrigger({ className, children, ...props }) {
  return <DropdownPrimitive.SubTrigger className={cn("flex cursor-default select-none items-center rounded-md px-2 py-2 outline-none focus:bg-muted", className)} {...props}>{children}<ChevronRight className="ml-auto h-4 w-4" /></DropdownPrimitive.SubTrigger>;
}
export function DropdownMenuSubContent({ className, ...props }) {
  return <DropdownPrimitive.SubContent className={cn("z-50 min-w-36 overflow-hidden rounded-xl border bg-white p-1.5 shadow-lg", className)} {...props} />;
}
