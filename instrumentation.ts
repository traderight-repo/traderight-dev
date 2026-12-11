import * as Sentry from "@sentry/nextjs";

// Server and edge error reporting. With no DSN set (local dev, tests) Sentry stays off.
export function register() {
  Sentry.init({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    environment: process.env.VERCEL_ENV ?? "development",
    // collect nothing personal: no user info, cookies, headers, query strings or request/response bodies
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
    tracesSampleRate: 0,
    // emails and other side effects log failures with console.error and carry on; report those too
    integrations: [Sentry.captureConsoleIntegration({ levels: ["error"] })],
  });
}

export const onRequestError = Sentry.captureRequestError;
