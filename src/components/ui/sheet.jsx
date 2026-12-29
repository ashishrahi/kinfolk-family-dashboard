"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;
export const SheetTitle = DialogPrimitive.Title;

export function SheetContent({ className, side = "left", children, hideCloseButton = false, ...props }) {
  const sideClasses = side === "right"
    ? "inset-y-0 right-0 h-dvh w-[300px] max-w-[86vw] border-l"
    : "inset-y-0 left-0 h-dvh w-[300px] max-w-[86vw] border-r";
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-[2px]" />
      <DialogPrimitive.Content className={cn("fixed z-50 overflow-y-auto bg-white shadow-xl outline-none", sideClasses, className)} {...props}>
        {children}
        {!hideCloseButton && (
          <DialogPrimitive.Close className="absolute right-3 top-3 rounded-md p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label="Close navigation">
            <X className="h-4 w-4" />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
