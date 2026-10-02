import { describe, expect, it } from "vitest";
import { buildQueries, findMatches, scoreCandidate } from "./match";
import { estimateQuota } from "./quota";
import type { Track, VideoCandidate } from "./types";

const track: Track = {
  id: "t1",
  title: "Du Hast",
  performer: "Rammstein",
  isCover: false,
  isTape: false,
  setLabel: "",
  position: 1,
};

function candidate(partial: Partial<VideoCandidate>): VideoCandidate {
  return {
    videoId: "v1",
    title: "",
    channelTitle: "",
    thumbnail: "",
    publishedAt: "",
    score: 0,
    ...partial,
  };
}

describe("scoreCandidate", () => {
  it("prefers exact artist and title matches on official channels", () => {
    const good = scoreCandidate(
      track,
      candidate({ title: "Rammstein - Du Hast (Official Video)", channelTitle: "Rammstein Official" }),
    );
    const bad = scoreCandidate(
      track,
      candidate({ title: "Du Hast Karaoke Instrumental", channelTitle: "Karaoke King" }),
    );
    expect(good).toBeGreaterThan(bad);
    expect(good).toBeGreaterThan(100);
  });
});

describe("buildQueries", () => {
  it("adds the original artist fallback for covers", () => {
    const cover: Track = { ...track, isCover: true, originalArtist: "Original Band" };
    expect(buildQueries(cover, true)).toEqual([
      "Rammstein Du Hast",
      "Original Band Du Hast",
    ]);
    expect(buildQueries(cover, false)).toEqual(["Rammstein Du Hast"]);
  });
});

describe("findMatches", () => {
  it("falls back to the original artist when the first query has no results", async () => {
    const cover: Track = { ...track, isCover: true, originalArtist: "Original Band" };
    const search = async (query: string) =>
      query.startsWith("Original") ? [candidate({ videoId: "orig", title: "Original Band Du Hast" })] : [];

    const match = await findMatches(cover, true, search);
    expect(match.query).toBe("Original Band Du Hast");
    expect(match.selectedVideoId).toBe("orig");
  });

  it("returns no selection when there are no results", async () => {
    const match = await findMatches(track, false, async () => []);
    expect(match.selectedVideoId).toBeNull();
    expect(match.candidates).toHaveLength(0);
  });
});

describe("estimateQuota", () => {
  it("estimates search and insert costs", () => {
    const estimate = estimateQuota(10);
    expect(estimate.searchUnits).toBe(1000);
    expect(estimate.insertUnits).toBe(500);
    expect(estimate.total).toBe(1550);
    expect(estimate.capped).toBe(false);
  });

  it("caps at the configured maximum", () => {
    const estimate = estimateQuota(1000);
    expect(estimate.capped).toBe(true);
    expect(estimate.trackCount).toBe(1000);
  });
});
