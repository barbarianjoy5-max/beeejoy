"use client";

import React, { useEffect, useRef } from "react";
import { VisorRegion } from "../lib/types";

/**
 * Renders the admin-uploaded "visor content" video clipped inside the cyber-bee
 * mascot's VR visor. The region is expressed as fractions of the mascot video
 * frame so it stays aligned regardless of rendered size.
 *
 * Visual stack (bottom → top):
 *   1. visor screen video  — object-cover, slight overscan, curved-glass perspective
 *   2. cyan screen glow    — inset + outer glow so the visor feels emissive
 *   3. glass reflection    — diagonal specular streak (screen blend)
 *   4. top highlight       — soft radial specular near the upper edge
 *   5. inner vignette      — darkens visor edges like real glass
 */
export default function VisorVideoOverlay({
  videoUrl,
  region,
}: {
  videoUrl: string;
  region?: VisorRegion;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const r = region || { x: 0.4, y: 0.34, w: 0.2, h: 0.13, radius: 0.35 };

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = true;
    v.defaultMuted = true;
    const play = () => {
      const p = v.play();
      if (p !== undefined) p.catch(() => {});
    };
    if (v.readyState >= 2) play();
    else {
      v.addEventListener("loadeddata", play, { once: true });
      v.addEventListener("canplay", play, { once: true });
    }
    return () => {
      v.removeEventListener("loadeddata", play);
      v.removeEventListener("canplay", play);
    };
  }, [videoUrl]);

  if (!videoUrl) return null;

  const radiusPct = `${Math.round((r.radius ?? 0.35) * 100)}%`;

  return (
    <div
      className="pointer-events-none absolute z-20"
      style={{
        left: `${r.x * 100}%`,
        top: `${r.y * 100}%`,
        width: `${r.w * 100}%`,
        height: `${r.h * 100}%`,
      }}
      aria-hidden="true"
    >
      {/* Emissive cyan halo behind the visor glass */}
      <div
        className="absolute -inset-[18%] rounded-[50%]"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(34,211,238,0.28) 0%, rgba(34,211,238,0.10) 45%, transparent 70%)",
          filter: "blur(6px)",
        }}
      />

      {/* Visor glass body */}
      <div
        className="absolute inset-0 overflow-hidden"
        style={{
          borderRadius: radiusPct,
          boxShadow:
            "0 0 18px rgba(34,211,238,0.55), 0 0 42px rgba(34,211,238,0.22), inset 0 0 14px rgba(34,211,238,0.35), inset 0 0 3px rgba(165,243,252,0.6)",
          border: "1px solid rgba(103,232,249,0.35)",
          background: "#020617",
        }}
      >
        {/* Curved-glass perspective wrapper */}
        <div
          className="absolute inset-0"
          style={{
            transform: "perspective(500px) rotateX(7deg) scale(1.08)",
            transformOrigin: "center 30%",
          }}
        >
          <video
            ref={videoRef}
            key={videoUrl}
            src={videoUrl}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            className="h-full w-full object-cover"
            style={{ filter: "saturate(1.15) contrast(1.05) brightness(1.05)" }}
          />
        </div>

        {/* Diagonal glass reflection streak */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(115deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.05) 18%, transparent 32%)",
            mixBlendMode: "screen",
          }}
        />

        {/* Top specular highlight */}
        <div
          className="absolute inset-x-0 top-0 h-[38%]"
          style={{
            background:
              "radial-gradient(ellipse 90% 100% at 50% 0%, rgba(224,254,255,0.30) 0%, transparent 70%)",
            mixBlendMode: "screen",
          }}
        />

        {/* Inner glass vignette */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse at center, transparent 55%, rgba(2,6,23,0.55) 100%)",
          }}
        />
      </div>
    </div>
  );
}
