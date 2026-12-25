import type { Variants } from "motion/react";
import { motion, useAnimation } from "motion/react";
import type { HTMLAttributes, ReactNode, Ref } from "react";
import { useImperativeHandle } from "react";

import { cn } from "@/ui/primitives/cn";
import type { AnimateHandle } from "@/ui/widgets/row-animate-icon";

interface GlyphProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  ref?: Ref<AnimateHandle>;
  size?: number;
  title: string;
  variants: Variants;
}

/// Shared shell for small hover-animated line icons (24px grid, 2px stroke).
/// The parent row drives the animation through `ref`, like the other icons.
export function Glyph({
  children,
  className,
  ref,
  size = 16,
  title,
  variants,
  ...props
}: GlyphProps) {
  const controls = useAnimation();

  useImperativeHandle(ref, () => ({
    startAnimation: () => {
      controls.start("animate").catch(() => undefined);
    },
    stopAnimation: () => {
      controls.start("normal").catch(() => undefined);
    },
  }));

  return (
    <div className={cn(className)} {...props}>
      <motion.svg
        animate={controls}
        fill="none"
        height={size}
        initial="normal"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        variants={variants}
        viewBox="0 0 24 24"
        width={size}
        xmlns="http://www.w3.org/2000/svg"
      >
        <title>{title}</title>
        {children}
      </motion.svg>
    </div>
  );
}

export interface GlyphIconProps extends HTMLAttributes<HTMLDivElement> {
  ref?: Ref<AnimateHandle>;
  size?: number;
}
