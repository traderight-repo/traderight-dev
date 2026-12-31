import { vi } from "vitest";

// tests sign up fake @traderight.test users: never send real email (bounces hurt the sending domain)
vi.mock("@/lib/email", () => ({
  sendTemplate: vi.fn(async () => "test-email-id"),
  sendStatusEmail: vi.fn(async () => {}),
  sendExchangeEmail: vi.fn(async () => {}),
  sendWelcomeEmail: vi.fn(async () => {}),
}));

// never hit Pusher from tests; channel-name parsing stays real (it guards the auth route)
vi.mock("@/lib/realtime", async (importActual) => ({
  ...(await importActual<typeof import("@/lib/realtime")>()),
  notifyThread: vi.fn(async () => {}),
  notifyUser: vi.fn(async () => {}),
}));
