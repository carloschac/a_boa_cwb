import * as React from "react";
import { cn } from "@/lib/utils/cn";

export function Input({
  className,
  type,
  ...props
}: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      className={cn(
        "h-10 w-full rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm outline-none placeholder:text-neutral-500 focus-visible:ring-2 focus-visible:ring-orange-400 disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
