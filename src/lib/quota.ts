import type { QuotaEstimate } from "./types";

export const QUOTA = {
  search: 100,
  createPlaylist: 50,
  insertItem: 50,
};

export function getMaxTracks(): number {
  const raw = Number(process.env.NEXT_PUBLIC_MAX_TRACKS);
  return Number.isFinite(raw) && raw > 0 ? raw : 60;
}

export function estimateQuota(trackCount: number): QuotaEstimate {
  const cap = getMaxTracks();
  const effective = Math.min(trackCount, cap);
  const searchUnits = effective * QUOTA.search;
  const insertUnits = effective * QUOTA.insertItem;
  const createUnits = QUOTA.createPlaylist;
  return {
    searchUnits,
    insertUnits,
    createUnits,
    total: searchUnits + insertUnits + createUnits,
    trackCount,
    capped: trackCount > cap,
    cap,
  };
}
