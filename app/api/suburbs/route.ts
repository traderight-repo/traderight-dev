import type { NextRequest } from "next/server";
import { searchSuburbs } from "@/lib/suburbs";

// public: the register form needs it before sign-in. ~10 labels by name or postcode prefix, never the whole list.
export function GET(req: NextRequest) {
  return Response.json(searchSuburbs((req.nextUrl.searchParams.get("q") ?? "").slice(0, 60)));
}
