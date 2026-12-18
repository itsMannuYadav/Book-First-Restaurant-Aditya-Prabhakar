"use client";

import { Play } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  MAX_VIDEO_URL,
  parseVideoUrl,
  providerName,
  videoThumbnail,
} from "@/lib/menu/video";
import { t } from "@/lib/i18n/owner";

interface VideoLinkFieldProps {
  value: string;
  onChange: (value: string) => void;
}

/** Paste a YouTube / Instagram link; shows what guests will see. */
export function VideoLinkField({ value, onChange }: VideoLinkFieldProps) {
  const trimmed = value.trim();
  const video = trimmed ? parseVideoUrl(trimmed) : null;
  const invalid = Boolean(trimmed) && !video;
  const thumb = video ? videoThumbnail(video) : undefined;

  return (
    <div className="space-y-2">
      <Label htmlFor="item-video">
        Video link <span className="font-normal text-muted-foreground">{t("(optional)")}</span>
      </Label>
      <Input
        id="item-video"
        type="url"
        inputMode="url"
        placeholder={t("Paste a YouTube, Shorts or Instagram Reel link")}
        maxLength={MAX_VIDEO_URL}
        value={value}
        aria-invalid={invalid || undefined}
        aria-describedby="item-video-hint"
        onChange={(e) => onChange(e.target.value)}
      />
      <p
        id="item-video-hint"
        className={invalid ? "text-xs text-red-700" : "text-xs text-muted-foreground"}
      >
        {invalid
          ? t("That isn’t a YouTube or Instagram Reel link. Copy it from the app’s Share button.")
          : t("Guests tap to play it on your menu. Nothing loads until they do.")}
      </p>

      {video ? (
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-2">
          <div className="relative grid h-14 w-24 shrink-0 place-items-center overflow-hidden rounded-lg bg-gradient-to-br from-[#833ab4] via-[#e1306c] to-[#f77737]">
            {thumb ? (
              // eslint-disable-next-line @next/next/no-img-element -- remote thumbnail, tiny preview
              <img
                src={thumb}
                alt=""
                className="absolute inset-0 size-full object-cover"
              />
            ) : null}
            <span className="relative grid size-7 place-items-center rounded-full bg-black/60 text-white">
              <Play className="size-3.5 fill-current" aria-hidden />
            </span>
          </div>
          <div className="min-w-0 text-sm">
            <p className="font-medium text-foreground">
              {providerName(video)}
              {video.provider === "youtube" && video.vertical ? " Short" : ""}
              {video.provider === "instagram" ? " Reel" : " video"} linked
            </p>
            <a
              href={video.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-brand-ink underline underline-offset-2"
            >
              {t("Check it opens")}
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
