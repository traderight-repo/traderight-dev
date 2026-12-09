import { createAuthClient } from "better-auth/react";

// Browser-side calls go through /api/auth, so better-auth's rate limiting applies (e.g. sign-in brute force).
export const authClient = createAuthClient();
