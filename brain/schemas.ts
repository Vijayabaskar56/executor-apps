/** Output shapes of the read queries. */
import { array, number, object, record, string, type Infer } from "apps";

export const EntityRefSchema = object({
  id: string(),
  slug: string(),
  name: string(),
  type: string(),
});
export type EntityRef = Infer<typeof EntityRefSchema>;

export const EntitySchema = object({
  id: string(),
  slug: string(),
  type: string(),
  name: string(),
  aliases: array(string()),
  summary: string(),
  body: string(),
  status: string(),
  createdAt: string(),
  updatedAt: string(),
});
export type Entity = Infer<typeof EntitySchema>;

export const ClaimSchema = object({
  id: string(),
  kind: string(),
  text: string(),
  subject: string(),
  status: string(),
  scope: string(),
  tags: array(string()),
  confidence: number(),
  importance: number(),
  entity: EntityRefSchema.optional(),
  validFrom: string().optional(),
  validTo: string().optional(),
  supersededBy: string().optional(),
  episodeId: string().optional(),
  quote: string().optional(),
  agent: string().optional(),
  project: string().optional(),
  createdAt: string(),
  updatedAt: string(),
  useCount: number(),
});
export type Claim = Infer<typeof ClaimSchema>;

export const EpisodeSchema = object({
  id: string(),
  title: string(),
  body: string(),
  source: string(),
  sourceRef: string().optional(),
  agent: string().optional(),
  project: string().optional(),
  occurredAt: string(),
  createdAt: string(),
});
export type Episode = Infer<typeof EpisodeSchema>;

export const TaskSchema = object({
  id: string(),
  title: string(),
  detail: string(),
  status: string(),
  owner: string().optional(),
  project: string().optional(),
  dueAt: string().optional(),
  claimId: string().optional(),
  createdAt: string(),
  updatedAt: string(),
});
export type Task = Infer<typeof TaskSchema>;

export const ContextLinkSchema = object({
  id: string(),
  direction: string(),
  relation: string(),
  entity: object({ id: string(), slug: string(), name: string() }),
  note: string(),
  createdAt: string(),
});
export type ContextLink = Infer<typeof ContextLinkSchema>;

export const SearchResultSchema = object({
  type: string(),
  id: string(),
  title: string(),
  snippet: string(),
  score: number(),
  kind: string().optional(),
  status: string(),
  scope: string().optional(),
  entity: EntityRefSchema.optional(),
  updatedAt: string(),
});
export type SearchResult = Infer<typeof SearchResultSchema>;

export const StatsOutput = object({
  counts: object({
    entities: number(),
    claims: number(),
    claimsActive: number(),
    claimsSuperseded: number(),
    episodes: number(),
    links: number(),
    tasks: number(),
    tasksOpen: number(),
  }),
  activeByKind: record(number()),
  journal: array(
    object({
      id: string(),
      at: string(),
      actor: string().optional(),
      action: string(),
      refType: string().optional(),
      refId: string().optional(),
      detail: string(),
    }),
  ),
  generatedAt: string(),
});
export type Stats = Infer<typeof StatsOutput>;

export const SearchOutput = object({
  query: string(),
  results: array(SearchResultSchema),
});
export type Search = Infer<typeof SearchOutput>;

export const EntityListOutput = array(EntitySchema);
export type EntityList = Infer<typeof EntityListOutput>;

export const ContextOutput = object({
  entity: EntitySchema,
  claims: array(ClaimSchema),
  preferences: array(ClaimSchema),
  links: array(ContextLinkSchema),
  episodes: array(EpisodeSchema),
  tasks: array(TaskSchema),
  text: string(),
});
export type Context = Infer<typeof ContextOutput>;

export const BriefOutput = object({
  lane: string().optional(),
  project: EntitySchema.optional(),
  preferences: array(ClaimSchema),
  projects: array(EntitySchema),
  decisions: array(ClaimSchema),
  lessons: array(ClaimSchema),
  tasks: array(TaskSchema),
  text: string(),
});
export type Brief = Infer<typeof BriefOutput>;

export const TaskListOutput = array(TaskSchema);
export type TaskList = Infer<typeof TaskListOutput>;
