"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function SignOut({ className = "inline-flex min-h-11 items-center px-1 text-sm whitespace-nowrap underline", children = "Sign out" }: {
  className?: string; children?: ReactNode;
}) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        await authClient.signOut();
        router.replace("/sign-in");
        router.refresh();
      }}
    >
      {children}
    </button>
  );
}
