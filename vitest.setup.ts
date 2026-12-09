import { vi } from "vitest";

// tests sign up fake @traderight.test users: never send real email (bounces hurt the sending domain)
vi.mock("@/lib/email", () => ({
  sendTemplate: vi.fn(async () => "test-email-id"),
  sendStatusEmail: vi.fn(async () => {}),
}));
