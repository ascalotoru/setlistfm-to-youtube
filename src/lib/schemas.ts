import { z } from "zod";
import { DEFAULT_OPTIONS } from "./types";

export const optionsSchema = z.object({
  includeMainTapes: z.boolean().default(DEFAULT_OPTIONS.includeMainTapes),
  includeForeignTapes: z.boolean().default(DEFAULT_OPTIONS.includeForeignTapes),
  coverOriginals: z.boolean().default(DEFAULT_OPTIONS.coverOriginals),
  splitMedleys: z.boolean().default(DEFAULT_OPTIONS.splitMedleys),
});

export const setlistRequestSchema = z.object({
  url: z.string().trim().min(1),
  options: optionsSchema.default(DEFAULT_OPTIONS),
  refresh: z.boolean().default(false),
});

export const matchRequestSchema = z.object({
  tracks: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        performer: z.string(),
        originalArtist: z.string().optional(),
        isCover: z.boolean().default(false),
      }),
    )
    .min(1)
    .max(60),
  coverOriginals: z.boolean().default(true),
});

export const createPlaylistSchema = z.object({
  title: z.string().trim().min(1).max(150),
  description: z.string().trim().max(5000).default(""),
  privacyStatus: z.enum(["private", "public", "unlisted"]).default("private"),
});

export const insertItemsSchema = z.object({
  playlistId: z.string().min(1),
  videoIds: z.array(z.string().min(1)).min(1).max(25),
});

export type CreatePlaylistInput = z.infer<typeof createPlaylistSchema>;
export type InsertItemsInput = z.infer<typeof insertItemsSchema>;
