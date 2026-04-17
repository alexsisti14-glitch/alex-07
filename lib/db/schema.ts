import {
  pgTable,
  text,
  timestamp,
  integer,
  boolean,
  numeric,
  jsonb,
  primaryKey,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

/**
 * Mirror of GHL sub-account users (sales + delivery team).
 */
export const ghlUsers = pgTable("ghl_users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email"),
  role: text("role"),
  active: boolean("active").notNull().default(true),
  syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Mirror of GHL contacts.
 */
export const ghlContacts = pgTable(
  "ghl_contacts",
  {
    id: text("id").primaryKey(),
    firstName: text("first_name"),
    lastName: text("last_name"),
    email: text("email"),
    phone: text("phone"),
    companyName: text("company_name"),
    tags: jsonb("tags").$type<string[]>().default([]),
    ownerId: text("owner_id"),
    source: text("source"),
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    ownerIdx: index("ghl_contacts_owner_idx").on(t.ownerId),
    emailIdx: index("ghl_contacts_email_idx").on(t.email),
  }),
);

export const ghlPipelines = pgTable("ghl_pipelines", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
});

export const ghlStages = pgTable(
  "ghl_stages",
  {
    id: text("id").primaryKey(),
    pipelineId: text("pipeline_id").notNull(),
    name: text("name").notNull(),
    position: integer("position").notNull().default(0),
  },
  (t) => ({
    pipelineIdx: index("ghl_stages_pipeline_idx").on(t.pipelineId),
  }),
);

/**
 * Mirror of GHL opportunities (deal).
 * `stageEnteredAt` is maintained by the webhook handler when a stage change is detected;
 * stagnation detector reads it directly to compute days-in-stage.
 */
export const ghlOpportunities = pgTable(
  "ghl_opportunities",
  {
    id: text("id").primaryKey(),
    contactId: text("contact_id"),
    pipelineId: text("pipeline_id").notNull(),
    stageId: text("stage_id").notNull(),
    name: text("name"),
    status: text("status").notNull().default("open"), // open | won | lost | abandoned
    monetaryValue: numeric("monetary_value", { precision: 14, scale: 2 }),
    assignedTo: text("assigned_to"),
    stageEnteredAt: timestamp("stage_entered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    assignedIdx: index("ghl_opps_assigned_idx").on(t.assignedTo),
    stageIdx: index("ghl_opps_stage_idx").on(t.stageId),
    statusIdx: index("ghl_opps_status_idx").on(t.status),
    contactIdx: index("ghl_opps_contact_idx").on(t.contactId),
  }),
);

export const ghlTasks = pgTable(
  "ghl_tasks",
  {
    id: text("id").primaryKey(),
    contactId: text("contact_id"),
    title: text("title").notNull(),
    body: text("body"),
    assignedTo: text("assigned_to"),
    dueDate: timestamp("due_date", { withTimezone: true }),
    completed: boolean("completed").notNull().default(false),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    assignedIdx: index("ghl_tasks_assigned_idx").on(t.assignedTo),
    dueIdx: index("ghl_tasks_due_idx").on(t.dueDate),
    contactIdx: index("ghl_tasks_contact_idx").on(t.contactId),
  }),
);

/**
 * Append-only log of stage transitions. Lets us compute "days in stage" correctly
 * even when GHL doesn't expose stageEnteredAt directly.
 */
export const opportunityStageHistory = pgTable(
  "opportunity_stage_history",
  {
    id: text("id").primaryKey(),
    opportunityId: text("opportunity_id").notNull(),
    fromStageId: text("from_stage_id"),
    toStageId: text("to_stage_id").notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    oppIdx: index("opp_history_opp_idx").on(t.opportunityId),
  }),
);

/**
 * Threshold in days before an opportunity in a given pipeline/stage is flagged as stagnant.
 * Either pipeline-wide (stageId null) or stage-specific.
 */
export const stagnationRules = pgTable(
  "stagnation_rules",
  {
    id: text("id").primaryKey(),
    pipelineId: text("pipeline_id").notNull(),
    stageId: text("stage_id"),
    thresholdDays: integer("threshold_days").notNull(),
    enabled: boolean("enabled").notNull().default(true),
  },
  (t) => ({
    uniq: uniqueIndex("stagnation_rules_uniq").on(t.pipelineId, t.stageId),
  }),
);

export const alerts = pgTable(
  "alerts",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(), // stagnant_opportunity | overdue_task | ...
    entityType: text("entity_type").notNull(), // opportunity | task | contact
    entityId: text("entity_id").notNull(),
    ownerId: text("owner_id"),
    severity: text("severity").notNull().default("warning"), // info | warning | critical
    message: text("message").notNull(),
    status: text("status").notNull().default("open"), // open | acknowledged | resolved | snoozed
    snoozedUntil: timestamp("snoozed_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
  },
  (t) => ({
    dedup: uniqueIndex("alerts_dedup").on(t.type, t.entityId),
    statusIdx: index("alerts_status_idx").on(t.status),
    ownerIdx: index("alerts_owner_idx").on(t.ownerId),
  }),
);

export const assignmentsLog = pgTable("assignments_log", {
  id: text("id").primaryKey(),
  entityType: text("entity_type").notNull(), // task | opportunity
  entityId: text("entity_id").notNull(),
  fromUserId: text("from_user_id"),
  toUserId: text("to_user_id").notNull(),
  reason: text("reason"), // manual | auto_round_robin | capacity_rebalance
  actorId: text("actor_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const userCapacity = pgTable("user_capacity", {
  userId: text("user_id").primaryKey(),
  maxActiveTasks: integer("max_active_tasks").notNull().default(10),
  maxActiveDeals: integer("max_active_deals").notNull().default(20),
  slaHours: integer("sla_hours").notNull().default(24),
  notes: text("notes"),
});

export const syncState = pgTable("sync_state", {
  entity: text("entity").primaryKey(), // contacts | opportunities | tasks | users | pipelines
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  lastCursor: text("last_cursor"),
  lastResult: jsonb("last_result").$type<{ inserted: number; updated: number; error?: string }>(),
});

/**
 * Idempotency store for GHL webhook events: we only process each event id once.
 */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(),
    payload: jsonb("payload").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    error: text("error"),
  },
  (t) => ({
    typeIdx: index("webhook_events_type_idx").on(t.type),
  }),
);

/**
 * Application users — mirrors `auth.users` from Supabase by id.
 */
export const appUsers = pgTable("app_users", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  role: text("role").notNull().default("member"), // admin | manager | member
  ghlUserId: text("ghl_user_id"), // mapping to the GHL user (for assignment-back)
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
