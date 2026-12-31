import { CalendarClock, HardHat, type LucideIcon, Plug, Wrench } from "lucide-react";

/** The one list of request categories: label, icon and accent (tint background + AA text, tokens in globals.css). */
export const CATEGORY = {
  parts: { label: "Parts", Icon: Plug, accent: "bg-parts-tint text-parts" },
  tools: { label: "Tools", Icon: Wrench, accent: "bg-tools-tint text-tools" },
  equipment: { label: "Equipment", Icon: HardHat, accent: "bg-equipment-tint text-equipment" },
  hire: { label: "Hire", Icon: CalendarClock, accent: "bg-hire-tint text-hire" }, // equipment to hire for a job
} satisfies Record<string, { label: string; Icon: LucideIcon; accent: string }>;

export type Category = keyof typeof CATEGORY;
export const CATEGORIES = Object.keys(CATEGORY) as Category[];

export const isCategory = (v: unknown): v is Category => typeof v === "string" && Object.hasOwn(CATEGORY, v);
