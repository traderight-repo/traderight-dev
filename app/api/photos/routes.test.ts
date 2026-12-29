import { beforeEach, expect, test, vi } from "vitest";

type Viewer = { id: string; role?: string; verificationStatus?: string };
const s = vi.hoisted(() => ({
  user: null as Viewer | null,
  rows: [] as Record<string, unknown>[],
  get: vi.fn(),
}));
vi.mock("@/lib/access", async (importActual) => ({
  landingFor: (await importActual<typeof import("@/lib/access")>()).landingFor,
  currentUser: async () => s.user,
}));
vi.mock("@/db", () => ({ db: { select: () => ({ from: () => ({ where: async () => s.rows }) }) } }));
vi.mock("@vercel/blob", () => ({ get: s.get }));

const { GET: requestPhoto } = await import("./requests/[id]/route");
const { GET: avatar } = await import("./avatars/[userId]/route");

const KEY = "https://x.private.blob.vercel-storage.com/requests/r1/a.jpg";
const req = () => requestPhoto(new Request("http://x"), { params: Promise.resolve({ id: "r1" }) });
const ava = () => avatar(new Request("http://x"), { params: Promise.resolve({ userId: "u2" }) });
const member = (id = "u1"): Viewer => ({ id, verificationStatus: "verified" });

beforeEach(() => {
  s.user = member();
  s.rows = [{ photoUrl: KEY, buyerId: "b1", hiddenAt: null, image: KEY }];
  s.get.mockReset().mockResolvedValue({ statusCode: 200, stream: "bytes", blob: { contentType: "image/jpeg" } });
});

test("verified members get the photo, privately cached, from the private store", async () => {
  const r = await req();
  expect(r.status).toBe(200);
  expect(r.headers.get("Cache-Control")).toBe("private, max-age=300");
  expect(s.get).toHaveBeenCalledWith(KEY, { access: "private" });
  expect((await ava()).status).toBe(200);
});

test("404 for signed-out, pending, declined and suspended users, without touching the store", async () => {
  for (const u of [null, { id: "u1", verificationStatus: "pending" }, { id: "u1", verificationStatus: "declined" }, { id: "u1", verificationStatus: "suspended" }]) {
    s.user = u;
    expect((await req()).status).toBe(404);
    expect((await ava()).status).toBe(404);
  }
  expect(s.get).not.toHaveBeenCalled();
});

test("admins get photos, including a hidden request's", async () => {
  s.user = { id: "a1", role: "admin" };
  s.rows[0].hiddenAt = new Date();
  expect((await req()).status).toBe(200);
});

test("a hidden request's photo is for its buyer only", async () => {
  s.rows[0].hiddenAt = new Date();
  expect((await req()).status).toBe(404);
  s.user = member("b1");
  expect((await req()).status).toBe(200);
});

test("404 when there is no row, no photo, or the blob is gone", async () => {
  s.rows = [];
  expect((await req()).status).toBe(404);
  expect((await ava()).status).toBe(404);
  s.rows = [{ photoUrl: null, buyerId: "b1", hiddenAt: null, image: null }];
  expect((await req()).status).toBe(404);
  expect((await ava()).status).toBe(404);
  s.rows = [{ photoUrl: KEY, buyerId: "b1", hiddenAt: null, image: KEY }];
  s.get.mockResolvedValue(null);
  expect((await req()).status).toBe(404);
});

test("page srcs are route paths, versioned by the stored URL, never blob URLs", async () => {
  const { avatarSrc, requestPhotoSrc } = await import("@/lib/photos");
  expect(avatarSrc("u2", null)).toBeNull();
  expect(requestPhotoSrc("r1", KEY)).toMatch(/^\/api\/photos\/requests\/r1\?v=\w+$/);
  expect(avatarSrc("u2", KEY)).not.toBe(avatarSrc("u2", KEY.replace("a.jpg", "b.jpg")));
});
