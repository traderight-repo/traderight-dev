"use client";

import { type ReactNode, useEffect, useId, useRef, useState } from "react";

/**
 * Disclosure dropdown: button (aria-expanded) + panel. Escape and click-outside close it, focus moves into the panel on
 * open and back to the button on Escape. The panel stays mounted (hidden) so server-action forms inside it can submit.
 */
export function Menu({ trigger, triggerClassName, panelClassName, children }: {
  trigger: ReactNode; triggerClassName: string; panelClassName: string; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>("a, button")?.focus();
    const outside = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={root} className="relative"
      onBlur={(e) => !root.current?.contains(e.relatedTarget) && e.relatedTarget && setOpen(false)}>
      <button ref={button} type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className={triggerClassName}>
        {trigger}
      </button>
      <div ref={panel} id={id} hidden={!open} className={panelClassName}
        onClick={(e) => (e.target as Element).closest("a, button") && setOpen(false)}>
        {children}
      </div>
    </div>
  );
}
