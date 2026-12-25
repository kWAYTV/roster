import type { Variants } from "motion/react";

import { Glyph, type GlyphIconProps } from "./glyph";

const VARIANTS: Variants = {
  animate: { transition: { duration: 0.35 }, x: [0, 2, 0] },
  normal: { transition: { duration: 0.2 }, x: 0 },
};

export function CartIcon(props: GlyphIconProps) {
  return (
    <Glyph title="Buy" variants={VARIANTS} {...props}>
      <circle cx="8" cy="21" r="1" />
      <circle cx="19" cy="21" r="1" />
      <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
    </Glyph>
  );
}
