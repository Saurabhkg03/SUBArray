"use client";

import { useState } from "react";
import { cn, faviconUrl, iconUrl } from "@/lib/utils";

interface ServiceLogoProps {
  name?: string;
  logo?: string;
  logoUrl?: string;
  icon?: string;
  domain?: string;
  color?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}

export function ServiceLogo({
  name,
  logo,
  logoUrl,
  icon,
  domain,
  color = "#34d399",
  size = "md",
  className,
}: ServiceLogoProps) {
  const [step, setStep] = useState(0);

  const candidates: { src: string; mode: "full" | "contain" }[] = [];
  if (logoUrl) candidates.push({ src: logoUrl, mode: "full" });
  if (domain) {
    const fav = faviconUrl(domain, 128);
    if (fav) candidates.push({ src: fav, mode: "full" });
  }
  if (icon) {
    const ic = iconUrl(icon);
    if (ic) candidates.push({ src: ic, mode: "contain" });
  }

  const current = candidates[step];
  const fallback = (logo || (name || "S").slice(0, 1)).toUpperCase();
  const isNeutral =
    color.toLowerCase() === "#ffffff" ||
    color.toLowerCase() === "#fff" ||
    color.toLowerCase() === "white";

  const background = current?.mode === "full"
    ? "#ffffff"
    : isNeutral
    ? "#242426"
    : `${color}22`;

  const ringColor = current?.mode === "full"
    ? "rgba(255,255,255,0.12)"
    : isNeutral
    ? "rgba(255,255,255,0.12)"
    : `${color}45`;

  return (
    <div
      className={cn("service-logo", `service-logo-${size}`, className)}
      style={{
        background,
        color: isNeutral ? "#ffffff" : color,
        boxShadow: `inset 0 0 0 1px ${ringColor}`,
      }}
      aria-hidden="true"
    >
      {current ? (
        <img
          src={current.src}
          alt={name || ""}
          className={
            current.mode === "full"
              ? "service-logo-custom-img"
              : "service-logo-icon-img"
          }
          onError={() => setStep((s) => s + 1)}
          loading="lazy"
        />
      ) : (
        <span className="service-logo-glyph">{fallback.slice(0, 2)}</span>
      )}
    </div>
  );
}
