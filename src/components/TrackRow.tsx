"use client";

import Image from "next/image";
import { useI18n } from "@/i18n/provider";
import type { Track, TrackMatch } from "@/lib/types";

export function TrackRow({
  track,
  match,
  selectedVideoId,
  excluded,
  searching,
  canMoveUp,
  canMoveDown,
  onSelect,
  onToggleExclude,
  onMoveUp,
  onMoveDown,
}: {
  track: Track;
  match?: TrackMatch;
  selectedVideoId: string | null;
  excluded: boolean;
  searching: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onSelect: (videoId: string) => void;
  onToggleExclude: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const { dict } = useI18n();
  const candidates = match?.candidates ?? [];

  return (
    <li
      className={`rounded-lg border border-border bg-surface p-3 transition-opacity ${
        excluded ? "opacity-40" : ""
      }`}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 w-7 shrink-0 text-right font-mono text-xs text-muted">
          {track.position}
        </span>

        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{track.title}</p>
          <p className="truncate text-sm text-muted">
            {track.performer}
            {track.originalArtist ? ` · ${track.originalArtist}` : ""}
            {track.setLabel ? ` · ${track.setLabel}` : ""}
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            {track.isTape ? <Badge>Tape</Badge> : null}
            {track.isCover ? <Badge>Cover</Badge> : null}
            {track.info ? <Badge>{track.info}</Badge> : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <IconButton
            label={dict.actions.moveUp}
            onClick={onMoveUp}
            disabled={!canMoveUp}
          >
            ↑
          </IconButton>
          <IconButton
            label={dict.actions.moveDown}
            onClick={onMoveDown}
            disabled={!canMoveDown}
          >
            ↓
          </IconButton>
          <button
            type="button"
            onClick={onToggleExclude}
            className="rounded-md border border-border px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-foreground"
          >
            {excluded ? dict.actions.retry : dict.actions.remove}
          </button>
        </div>
      </div>

      {!excluded ? (
        <div className="mt-2 pl-10">
          {searching ? (
            <p className="text-xs text-muted">{dict.match.searching}</p>
          ) : candidates.length === 0 ? (
            match ? (
              <p className="text-xs text-amber-400">{dict.match.notFound}</p>
            ) : null
          ) : (
            <ul className="grid gap-1.5">
              {candidates.map((candidate) => {
                const active = candidate.videoId === selectedVideoId;
                return (
                  <li key={candidate.videoId}>
                    <label
                      className={`flex cursor-pointer items-center gap-2 rounded-md border p-1.5 ${
                        active
                          ? "border-accent bg-accent-soft"
                          : "border-border hover:bg-surface-2"
                      }`}
                    >
                      <input
                        type="radio"
                        name={`match-${track.id}`}
                        checked={active}
                        onChange={() => onSelect(candidate.videoId)}
                        className="accent-[var(--accent)]"
                      />
                      {candidate.thumbnail ? (
                        <Image
                          src={candidate.thumbnail}
                          alt=""
                          width={64}
                          height={36}
                          className="h-9 w-16 rounded object-cover"
                          unoptimized
                        />
                      ) : null}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs">
                          {candidate.title}
                        </span>
                        <span className="block truncate text-[11px] text-muted">
                          {candidate.channelTitle}
                        </span>
                      </span>
                      <a
                        href={`https://www.youtube.com/watch?v=${candidate.videoId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={dict.match.preview}
                        className="shrink-0 rounded-md border border-border px-2 py-1 text-[11px] text-muted hover:bg-surface-2 hover:text-foreground"
                      >
                        {dict.match.preview}
                      </a>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </li>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted">
      {children}
    </span>
  );
}

function IconButton({
  children,
  label,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="h-7 w-7 rounded-md border border-border text-sm hover:bg-surface-2 disabled:opacity-30"
    >
      {children}
    </button>
  );
}
