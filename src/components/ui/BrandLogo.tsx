import React from "react";

export const BrandLogo: React.FC<{ className?: string }> = ({ className = "w-7 h-7" }) => (
  <img
    src="/brand/cauldron-icon.png"
    alt="Cauldron by Fernace Lab"
    className={`rounded-lg object-cover ${className}`}
    draggable={false}
  />
);
