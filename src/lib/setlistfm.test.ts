import { describe, expect, it } from "vitest";
import { normalizeSetlist, parseSetlistId } from "./setlistfm";
import type { RawSetlist } from "./types";

describe("parseSetlistId", () => {
  it("extracts the id from a full setlist.fm URL", () => {
    expect(
      parseSetlistId(
        "https://www.setlist.fm/setlist/rammstein/2024/veltins-arena-gelsenkirchen-germany-63ab8613.html",
      ),
    ).toBe("63ab8613");
  });

  it("ignores query strings and hashes", () => {
    expect(parseSetlistId("https://www.setlist.fm/setlist/x/2024/y-2bd6d45a.html#foo")).toBe(
      "2bd6d45a",
    );
  });

  it("accepts a bare id", () => {
    expect(parseSetlistId("63ab8613")).toBe("63ab8613");
  });

  it("returns null for junk", () => {
    expect(parseSetlistId("hello world")).toBeNull();
    expect(parseSetlistId("")).toBeNull();
  });
});

const raw: RawSetlist = {
  id: "abc123",
  eventDate: "01-01-2024",
  url: "https://www.setlist.fm/setlist/x",
  artist: { mbid: "m1", name: "Artist", sortName: "Artist", url: "" },
  venue: {
    id: "v1",
    name: "Venue",
    url: "",
    city: { name: "City", country: { code: "ES", name: "Spain" } },
  },
  sets: {
    set: [
      {
        song: [
          { name: "Song One" },
          { name: "Tape Song", tape: true },
          { name: "Foreign", tape: true, cover: { mbid: "c", name: "Other", sortName: "Other", url: "" } },
          { name: "Medley A / Medley B" },
          { name: "Cover Song", cover: { mbid: "c2", name: "Original", sortName: "Original", url: "" } },
        ],
      },
    ],
  },
};

describe("normalizeSetlist", () => {
  it("skips tapes by default and splits medleys", () => {
    const result = normalizeSetlist(raw, {
      includeMainTapes: false,
      includeForeignTapes: false,
      coverOriginals: true,
      splitMedleys: true,
    });
    const titles = result.tracks.map((track) => track.title);
    expect(titles).toEqual(["Song One", "Medley A", "Medley B", "Cover Song"]);
    expect(result.skippedTapes).toBe(2);
  });

  it("includes tapes when enabled and marks foreign tapes as performer", () => {
    const result = normalizeSetlist(raw, {
      includeMainTapes: true,
      includeForeignTapes: true,
      coverOriginals: true,
      splitMedleys: false,
    });
    const tape = result.tracks.find((track) => track.title === "Foreign");
    expect(tape?.performer).toBe("Other");
    expect(tape?.isTape).toBe(true);
    expect(result.skippedMedleys).toBe(1);
  });

  it("keeps cover original artist for fallback searches", () => {
    const result = normalizeSetlist(raw, {
      includeMainTapes: false,
      includeForeignTapes: false,
      coverOriginals: true,
      splitMedleys: true,
    });
    const cover = result.tracks.find((track) => track.title === "Cover Song");
    expect(cover?.isCover).toBe(true);
    expect(cover?.originalArtist).toBe("Original");
    expect(cover?.performer).toBe("Artist");
  });
});
