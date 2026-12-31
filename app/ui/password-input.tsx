"use client";

import { type ComponentProps, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

/** A `field-input` password box with a show/hide toggle inside it, so mobile users can check what they typed. */
export function PasswordInput({ id, className = "", ...props }: Omit<ComponentProps<"input">, "type"> & { id: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input {...props} id={id} type={shown ? "text" : "password"} className={`field-input w-full pr-12 ${className}`} />
      <button
        type="button" onClick={() => setShown(!shown)}
        aria-label={shown ? "Hide password" : "Show password"} aria-pressed={shown} aria-controls={id}
        className="absolute inset-y-0 right-0 flex w-11 min-h-11 items-center justify-center text-muted hover:text-navy"
      >
        {shown ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
      </button>
    </div>
  );
}
