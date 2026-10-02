import type { Track, TrackMatch, VideoCandidate } from "./types";

export type SearchFn = (query: string) => Promise<VideoCandidate[]>;

const STOPWORDS = new Set([
  "the",
  "a",
  "an",
  "of",
  "and",
  "feat",
  "ft",
  "with",
  "de",
  "la",
  "el",
  "los",
  "las",
  "y",
]);

export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenize(input: string): string[] {
  return normalizeText(input)
    .split(" ")
    .filter((token) => token.length > 1 && !STOPWORDS.has(token));
}

const NOISE_PATTERNS = [
  "karaoke",
  "instrumental",
  "tribute",
  "reaction",
  "cover by",
  "made famous",
  "guitar lesson",
  "tab",
  "backing track",
];

const OFFICIAL_HINTS = ["topic", "vevo", "official"];

export function scoreCandidate(track: Track, candidate: VideoCandidate): number {
  const titleNorm = normalizeText(candidate.title);
  const channelNorm = normalizeText(candidate.channelTitle);
  const titleTokens = tokenize(track.title);
  const artistTokens = tokenize(track.performer);

  let score = 0;

  if (titleTokens.length > 0) {
    const matched = titleTokens.filter((token) => titleNorm.includes(token)).length;
    score += (matched / titleTokens.length) * 100;
    if (matched === titleTokens.length) score += 40;
  }

  if (artistTokens.some((token) => titleNorm.includes(token))) score += 25;
  if (artistTokens.some((token) => channelNorm.includes(token))) score += 25;
  if (OFFICIAL_HINTS.some((hint) => channelNorm.includes(hint))) score += 15;
  if (titleNorm.startsWith(normalizeText(track.performer))) score += 10;

  for (const noise of NOISE_PATTERNS) {
    if (titleNorm.includes(noise)) score -= 60;
  }

  const extraLength = titleNorm.length - normalizeText(track.title).length;
  if (extraLength > 20) score -= Math.min(20, extraLength / 2);

  return Math.round(score);
}

export function buildQueries(track: Track, coverOriginals: boolean): string[] {
  const queries = [`${track.performer} ${track.title}`.trim()];
  if (track.isCover && coverOriginals && track.originalArtist) {
    queries.push(`${track.originalArtist} ${track.title}`.trim());
  }
  return queries;
}

function rank(track: Track, candidates: VideoCandidate[]): VideoCandidate[] {
  const seen = new Set<string>();
  return candidates
    .map((candidate) => ({ ...candidate, score: scoreCandidate(track, candidate) }))
    .filter((candidate) => {
      if (!candidate.videoId || seen.has(candidate.videoId)) return false;
      seen.add(candidate.videoId);
      return true;
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

export async function findMatches(
  track: Track,
  coverOriginals: boolean,
  search: SearchFn,
): Promise<TrackMatch> {
  const queries = buildQueries(track, coverOriginals);
  let candidates: VideoCandidate[] = [];
  let usedQuery = queries[0];

  for (const query of queries) {
    const results = await search(query);
    if (results.length === 0) continue;
    candidates = rank(track, results);
    usedQuery = query;
    if (candidates[0] && candidates[0].score >= 80) break;
  }

  return {
    trackId: track.id,
    query: usedQuery,
    candidates,
    selectedVideoId: candidates[0]?.videoId ?? null,
  };
}
