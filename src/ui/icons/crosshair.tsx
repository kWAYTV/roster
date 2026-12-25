import type { Variants } from "motion/react";

import { Glyph, type GlyphIconProps } from "./glyph";

const VARIANTS: Variants = {
  animate: { rotate: 90, transition: { duration: 0.35 } },
  normal: { rotate: 0, transition: { duration: 0.2 } },
};

export function CrosshairIcon(props: GlyphIconProps) {
  return (
    <Glyph title="Loadout" variants={VARIANTS} {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="M22 12h-4" />
      <path d="M6 12H2" />
      <path d="M12 6V2" />
      <path d="M12 22v-4" />
    </Glyph>
  );
}
