"use client";

import React, { useEffect, useRef, useState } from "react";
import { HeroMediaConfig, HeroMediaPosition } from "../lib/types";

/**
 * Optional admin-configured GIF/Video shown behind the hero content.
 *
 * Stacking: rendered at -z-10 inside the hero <section> — the same layer as
 * the existing radial gradient — so it can never cover hero text, CTA
 * buttons or the Bee Mascot. pointer-events-none keeps it inert.
 *
 * Any load/playback failure hides the media entirely, leaving the original
 * hero untouched.
 */

const PRESET_CLASSES: Record<Exclude<HeroMediaPosition, "custom">, string> = {
  "top-left": "top-6 left-6",
  "top-center": "top-6 left-1/2 -translate-x-1/2",
  "top-right": "top-6 right-6",
  "center-left": "top-1/2 left-6 -translate-y-1/2",
  "center": "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
  "center-right": "top-1/2 right-6 -translate-y-1/2",
  "bottom-left": "bottom-6 left-6",
  "bottom-center": "bottom-6 left-1/2 -translate-x-1/2",
  "bottom-right": "bottom-6 right-6",
};

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return isDesktop;
}

export default function HeroMedia({ media }: { media: HeroMediaConfig | null }) {
  const isDesktop = useIsDesktop();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);

  const url = media?.media_url;
  const type = media?.type;

  // Reset failure state when the configured media changes.
  useEffect(() => {
    setFailed(false);
  }, [url, type]);

  // Autoplay fallback for video (same pattern as the hero mascot video).
  useEffect(() => {
    const video = videoRef.current;
    if (!video || type !== "video" || !url) return;
    video.muted = true;
    video.defaultMuted = true;
    const play = () => {
      const p = video.play();
      if (p !== undefined) p.catch(() => setFailed(true));
    };
    if (video.readyState >= 2) play();
    else {
      video.addEventListener("loadeddata", play, { once: true });
      video.addEventListener("canplay", play, { once: true });
    }
    return () => {
      video.removeEventListener("loadeddata", play);
      video.removeEventListener("canplay", play);
    };
  }, [url, type]);

  if (!media?.enabled || !url || failed) return null;
  if (isDesktop && media.show_on_desktop === false) return null;
  if (!isDesktop && media.show_on_mobile === false) return null;

  const w = isDesktop ? media.desktop_width : media.mobile_width;
  const h = isDesktop ? media.desktop_height : media.mobile_height;

  const sizeStyle: React.CSSProperties = {
    width: w > 0 ? `${w}px` : "auto",
    height: h > 0 ? `${h}px` : "auto",
    maxWidth: "88vw",
    maxHeight: isDesktop ? "62vh" : "48vh",
  };

  let positionClass = "";
  let positionStyle: React.CSSProperties = {};
  if (media.position === "custom") {
    // Centered on the configured point and clamped so the media stays inside
    // the hero section bounds.
    const x = Math.min(95, Math.max(5, media.offset_x));
    const y = Math.min(95, Math.max(5, media.offset_y));
    positionStyle = {
      left: `${x}%`,
      top: `${y}%`,
      transform: "translate(-50%, -50%)",
    };
  } else {
    positionClass = PRESET_CLASSES[media.position] || PRESET_CLASSES["bottom-right"];
  }

  const mediaEl =
    type === "gif" ? (
      <img
        src={url}
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
        draggable={false}
        onError={() => setFailed(true)}
        className="block object-contain select-none"
        style={sizeStyle}
      />
    ) : (
      <video
        ref={videoRef}
        key={url}
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        disablePictureInPicture
        controlsList="nodownload nofullscreen noremoteplayback"
        onError={() => setFailed(true)}
        className="block object-contain select-none"
        style={sizeStyle}
      >
        {url.toLowerCase().endsWith(".webm") ? (
          <source src={url} type="video/webm" />
        ) : (
          <>
            <source src={url} type="video/mp4" />
            <source src={url} type="video/webm" />
          </>
        )}
      </video>
    );

  return (
    <div
      className={`pointer-events-none absolute z-[1] ${positionClass}`}
      style={positionStyle}
      aria-hidden="true"
    >
      {mediaEl}
    </div>
  );
}
