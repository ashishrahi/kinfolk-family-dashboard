import { isValidElement } from "react";
import { Button } from "@/components/ui/button";

export function PageHeading({ eyebrow, title, description, action, onAction, icon: Icon }) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="mb-2 text-xs font-medium tracking-[0.01em] text-primary">{eyebrow}</p>}
        <h1 className="text-[25px] font-semibold leading-tight tracking-[-0.035em] sm:text-[30px]">{title}</h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
      {action && (isValidElement(action)
        ? action
        : <Button onClick={onAction} className="self-start sm:self-auto">{Icon && <Icon className="h-4 w-4" />}{action}</Button>)}
    </div>
  );
}
