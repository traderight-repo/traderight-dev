import { relations, sql } from "drizzle-orm";
import { pgTable, text, timestamp, boolean, index, doublePrecision, integer, uniqueIndex, unique, date, check } from "drizzle-orm/pg-core";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  role: text("role"),
  banned: boolean("banned").default(false),
  banReason: text("ban_reason"),
  banExpires: timestamp("ban_expires"),
  phone: text("phone").notNull(),
  licenceNumber: text("licence_number").notNull().unique(),
  licenceState: text("licence_state").notNull(),
  homeRegion: text("home_region").notNull(),
  // nullable: members who registered before suburbs existed are prompted to set one
  homeSuburb: text("home_suburb"),
  homeLat: doublePrecision("home_lat"),
  homeLng: doublePrecision("home_lng"),
  trade: text("trade").default("electrical"),
  verificationStatus: text("verification_status").notNull().default("pending"),
  // unique: an invite code signs up one member; null for members and admins from before invites
  inviteCode: text("invite_code").unique(),
  termsVersion: text("terms_version"),
  termsAcceptedAt: timestamp("terms_accepted_at"),
  // set by the admin on approval (read from the licence photo before it is purged); YYYY-MM-DD, Perth date
  licenceExpiresAt: date("licence_expires_at", { mode: "string" }),
  licenceExpiryWarnedAt: timestamp("licence_expiry_warned_at"),
  onboardingDismissedAt: timestamp("onboarding_dismissed_at"), // "Hide" on the Get started card
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    impersonatedBy: text("impersonated_by"),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));

// One row per uploaded licence photo; storageKey is nulled when the image is purged.
export const licenceSubmission = pgTable(
  "licence_submission",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    storageKey: text("storage_key"),
    submittedAt: timestamp("submitted_at").defaultNow().notNull(),
    reviewedAt: timestamp("reviewed_at"),
    outcome: text("outcome"), // null = awaiting review | approved | declined | suspended (closed unreviewed)
    purgedAt: timestamp("purged_at"),
  },
  (t) => [index("licence_submission_userId_idx").on(t.userId)],
);

// Append-only: the app only ever inserts here. No FKs, so the trail outlives deleted accounts.
export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    adminId: text("admin_id").notNull(),
    targetUserId: text("target_user_id").notNull(),
    action: text("action").notNull(), // approve | decline | suspend | restore | hide-request | hide-offer | hide-review | dismiss-report | view-exchange
    reason: text("reason"), // required for decline/suspend; shown to the member
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("admin_audit_log_targetUserId_idx").on(t.targetUserId)],
);

// A buyer's request for a part/tool. Location is the buyer's home suburb centroid at post time, never an address.
export const exchangeRequest = pgTable(
  "exchange_request",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    buyerId: text("buyer_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    category: text("category").notNull(), // parts | tools | equipment | hire
    partNumber: text("part_number"),
    description: text("description").notNull(),
    quantity: integer("quantity").notNull().default(1),
    photoUrl: text("photo_url"),
    region: text("region").notNull(), // kept for admin filtering
    suburb: text("suburb").notNull(),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    status: text("status").notNull().default("open"), // open | accepted | completed | cancelled
    createdAt: timestamp("created_at").defaultNow().notNull(),
    acceptedAt: timestamp("accepted_at"),
    completedAt: timestamp("completed_at"),
    closedAt: timestamp("closed_at"), // set when the buyer closed it; such a request can't be reopened
    hiddenAt: timestamp("hidden_at"), // hidden by an admin
  },
  (t) => [
    index("exchange_request_status_createdAt_idx").on(t.status, t.createdAt),
    check("exchange_request_quantity_range", sql`${t.quantity} between 1 and 999`),
  ],
);

export const offer = pgTable(
  "offer",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    requestId: text("request_id").notNull().references(() => exchangeRequest.id, { onDelete: "cascade" }),
    sellerId: text("seller_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    priceCents: integer("price_cents").notNull(),
    details: text("details").notNull(),
    pickupSuburb: text("pickup_suburb").notNull(),
    // cancelled = the accepted exchange didn't go ahead; closed = lost to another offer or the buyer closed the request
    status: text("status").notNull().default("pending"), // pending | accepted | completed | cancelled | closed
    createdAt: timestamp("created_at").defaultNow().notNull(),
    decidedAt: timestamp("decided_at"),
    buyerConfirmedAt: timestamp("buyer_confirmed_at"),
    sellerConfirmedAt: timestamp("seller_confirmed_at"),
    completedAt: timestamp("completed_at"),
    cancelledAt: timestamp("cancelled_at"),
    cancelledBy: text("cancelled_by"), // user id, no FK
    cancelReason: text("cancel_reason"),
    hiddenAt: timestamp("hidden_at"), // hidden by an admin
    // an accepted offer is the chat thread: per-side read marker (unread, "Seen") and new-message email throttle
    buyerLastReadAt: timestamp("buyer_last_read_at"),
    sellerLastReadAt: timestamp("seller_last_read_at"),
    buyerMessageEmailAt: timestamp("buyer_message_email_at"),
    sellerMessageEmailAt: timestamp("seller_message_email_at"),
  },
  (t) => [
    // race guard: at most one live (accepted or completed) offer per request; a cancelled one lets the request reopen
    uniqueIndex("offer_one_accepted").on(t.requestId).where(sql`status in ('accepted','completed')`),
    unique("offer_request_seller_unique").on(t.requestId, t.sellerId),
  ],
);

export const message = pgTable(
  "message",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    offerId: text("offer_id").notNull().references(() => offer.id, { onDelete: "cascade" }),
    senderId: text("sender_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("message_offerId_createdAt_idx").on(t.offerId, t.createdAt)],
);

// A blind 1-5 star review of the other party to a completed offer. revieweeRole keeps buyer and seller ratings apart.
export const review = pgTable(
  "review",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    offerId: text("offer_id").notNull().references(() => offer.id, { onDelete: "cascade" }),
    reviewerId: text("reviewer_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    revieweeId: text("reviewee_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    revieweeRole: text("reviewee_role").notNull(), // buyer | seller
    stars: integer("stars").notNull(),
    comment: text("comment"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    hiddenAt: timestamp("hidden_at"),
  },
  (t) => [
    unique("review_offer_reviewer_unique").on(t.offerId, t.reviewerId),
    index("review_reviewee_role_idx").on(t.revieweeId, t.revieweeRole),
  ],
);

// A member's report of a request, offer, review, member or exchange (a dispute). targetId has no FK: targets differ.
export const report = pgTable(
  "report",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    reporterId: text("reporter_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    targetType: text("target_type").notNull(), // request | offer | review | member | exchange
    targetId: text("target_id").notNull(),
    targetUserId: text("target_user_id").notNull(), // owner of the content
    reason: text("reason").notNull(),
    status: text("status").notNull().default("open"), // open | dismissed | actioned
    createdAt: timestamp("created_at").defaultNow().notNull(),
    resolvedAt: timestamp("resolved_at"),
    resolvedBy: text("resolved_by"),
  },
  (t) => [
    unique("report_reporter_target_unique").on(t.reporterId, t.targetType, t.targetId),
    index("report_status_createdAt_idx").on(t.status, t.createdAt),
  ],
);

// Pilot access: registration needs an unused, unrevoked, unexpired invite. "Used" = a user row has this code.
export const invite = pgTable("invite", {
  code: text("code").primaryKey(),
  email: text("email"), // set when issued from the waitlist
  note: text("note"),
  createdBy: text("created_by").notNull(), // admin id, no FK
  createdAt: timestamp("created_at").defaultNow().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  revokedAt: timestamp("revoked_at"),
});

// People asking to join before they have an invite. No account until invited.
export const waitlist = pgTable("waitlist", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  phone: text("phone").notNull(),
  suburb: text("suburb").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  inviteCode: text("invite_code").references(() => invite.code),
});

// Pilot feedback from members about the app itself (not content: that's `report`).
export const feedback = pgTable(
  "feedback",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    message: text("message").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    doneAt: timestamp("done_at"),
    doneBy: text("done_by"),
    adminNote: text("admin_note"),
  },
  (t) => [index("feedback_doneAt_createdAt_idx").on(t.doneAt, t.createdAt), index("feedback_userId_createdAt_idx").on(t.userId, t.createdAt)],
);

// In-app notifications (the bell). kind uses the email template vocabulary plus "new-message", "licence-approved".
export const notification = pgTable(
  "notification",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    href: text("href").notNull(), // app path, e.g. /exchange/threads/<offerId>
    category: text("category"), // the request's category, for offer/request notifications
    createdAt: timestamp("created_at").defaultNow().notNull(),
    readAt: timestamp("read_at"),
  },
  (t) => [index("notification_userId_readAt_createdAt_idx").on(t.userId, t.readAt, t.createdAt)],
);

// Web Push subscriptions (one per browser/device). Rows whose endpoint answers 404/410 are deleted by sendPush.
export const pushSubscription = pgTable("push_subscription", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [index("push_subscription_userId_idx").on(t.userId)]);
