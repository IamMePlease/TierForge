import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type {
  BoardConfig,
  PlacementsMap,
  TierItem,
  TierRow,
} from '../types/tier.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  username: text('username'),
  passwordHash: text('password_hash'),
  emailVerified: boolean('email_verified').notNull().default(false),
  displayName: text('display_name').notNull().default(''),
  avatarUrl: text('avatar_url').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const emailVerifications = pgTable('email_verifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  email: text('email').notNull(),
  codeHash: text('code_hash').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  attempts: integer('attempts').notNull().default(0),
  consumed: boolean('consumed').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userSessions = pgTable('user_sessions', {
  id: serial('id').primaryKey(),
  tokenHash: text('token_hash').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const templates = pgTable('templates', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  authorId: integer('author_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  authorName: text('author_name').notNull().default('Community'),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  category: text('category').notNull().default('General'),
  tags: jsonb('tags').$type<string[]>().notNull().default([]),
  coverUrl: text('cover_url').notNull().default(''),
  startMode: text('start_mode').notNull().default('empty'),
  boardConfig: jsonb('board_config').$type<BoardConfig>().notNull(),
  tiersJson: jsonb('tiers_json').$type<TierRow[]>().notNull(),
  itemsJson: jsonb('items_json').$type<TierItem[]>().notNull(),
  initialPlacementsJson: jsonb('initial_placements_json')
    .$type<PlacementsMap>()
    .notNull(),
  useCount: integer('use_count').notNull().default(0),
  isPublic: boolean('is_public').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const rankings = pgTable('rankings', {
  id: serial('id').primaryKey(),
  shareId: text('share_id').notNull().unique(),
  userId: integer('user_id').references(() => users.id, {
    onDelete: 'cascade',
  }),
  templateId: integer('template_id').references(() => templates.id, {
    onDelete: 'set null',
  }),
  templateSlug: text('template_slug'),
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull().default(''),
  boardConfig: jsonb('board_config').$type<BoardConfig>().notNull(),
  tiersJson: jsonb('tiers_json').$type<TierRow[]>().notNull(),
  itemsJson: jsonb('items_json').$type<TierItem[]>().notNull(),
  placementsJson: jsonb('placements_json').$type<PlacementsMap>().notNull(),
  isPublic: boolean('is_public').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const uploadedAssets = pgTable('uploaded_assets', {
  id: text('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  filename: text('filename').notNull(),
  mimeType: text('mime_type').notNull(),
  byteSize: integer('byte_size').notNull(),
  dataBase64: text('data_base64').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  templates: many(templates),
  rankings: many(rankings),
  assets: many(uploadedAssets),
  verifications: many(emailVerifications),
  sessions: many(userSessions),
}));

export const templatesRelations = relations(templates, ({ one, many }) => ({
  author: one(users, {
    fields: [templates.authorId],
    references: [users.id],
  }),
  rankings: many(rankings),
}));

export const rankingsRelations = relations(rankings, ({ one }) => ({
  user: one(users, {
    fields: [rankings.userId],
    references: [users.id],
  }),
  template: one(templates, {
    fields: [rankings.templateId],
    references: [templates.id],
  }),
}));

export const uploadedAssetsRelations = relations(uploadedAssets, ({ one }) => ({
  user: one(users, {
    fields: [uploadedAssets.userId],
    references: [users.id],
  }),
}));
