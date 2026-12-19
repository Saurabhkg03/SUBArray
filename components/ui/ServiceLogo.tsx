"use client";

import { useState } from "react";
import { cn, iconUrl } from "@/lib/utils";

interface ServiceLogoProps {
  name?: string;
  logo?: string;
  logoUrl?: string;
  icon?: string;
  color?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}

export function ServiceLogo({
  name,
  logo,
  logoUrl,
  icon,
  color = "#ffffff",
  size = "md",
  className,
}: ServiceLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const src = logoUrl || (!imgFailed ? iconUrl(icon) : "");
  const fallback = (logo || (name || "S").slice(0, 1)).toUpperCase();
  const isNeutral =
    color.toLowerCase() === "#ffffff" ||
    color.toLowerCase() === "#fff" ||
    color.toLowerCase() === "white";

  const background = logoUrl
    ? "#1f1f1f"
    : isNeutral
    ? "#262626"
    : `${color}20`;

  const ringColor = isNeutral ? "rgba(255,255,255,0.14)" : `${color}45`;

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
      {src && !imgFailed ? (
        <img
          src={src}
          alt={name || ""}
          className={logoUrl ? "service-logo-custom-img" : "service-logo-icon-img"}
          onError={() => setImgFailed(true)}
          loading="lazy"
        />
      ) : (
        <span className="service-logo-glyph">{fallback.slice(0, 2)}</span>
      )}
    </div>
  );
}
