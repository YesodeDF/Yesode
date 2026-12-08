import { z } from 'zod';

export const createPropertySchema = z.object({
  name: z.string().trim().min(1).max(160),
  baseUrl: z.string().trim().min(1).max(512),
  groupKey: z.string().trim().min(1).max(64).optional(),
  defaultAccessPolicy: z.enum(['public', 'authenticated', 'restricted']).optional(),
  defaultExpectedIndexation: z.enum(['indexable', 'noindex', 'not_applicable']).optional(),
  crawlConfigJson: z.record(z.string(), z.unknown()).optional(),
});

export const verifyPropertySchema = z.object({
  propertyId: z.coerce.number().int().positive(),
  method: z.enum(['owner_override', 'meta_tag', 'dns_txt']).default('owner_override'),
});

export const enqueueCrawlSchema = z.object({
  propertyId: z.coerce.number().int().positive(),
  mode: z.enum(['http_only', 'http_plus_js']).default('http_only'),
  maxPages: z.coerce.number().int().min(1).max(1000).default(250),
});

export const createSeoTaskSchema = z.object({
  propertyId: z.coerce.number().int().positive(),
  recommendationId: z.coerce.number().int().positive().nullable().optional(),
  title: z.string().trim().min(1).max(240),
  taskScope: z.enum(['url_backed', 'global']).default('url_backed'),
  fingerprints: z.array(z.string()).default([]),
  affectedUrls: z.array(z.string()).default([]),
  assigneeUserId: z.coerce.number().int().positive().nullable().optional(),
});
