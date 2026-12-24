// The hat rack: more avatar hats in the spirit of the game's hats (classic hat
// types a mercenary might wear), drawn by us in inline SVG. Original drawings
// with our own names; none copies one of Valve's items. Same box and rules as
// the first hats in hat-art.tsx: a 40 x 30 view box that sits on the avatar's top
// edge, colours from `--hat-a`, `--hat-b`, `--hat-c` (flair-hats.css), and two
// shared tones for depth, `--hat-shade` and `--hat-shine`.
import type { ReactNode } from "react";

import { CLASSIC_HAT_SHAPES } from "./hats-rack-classic";
import { COSTUME_HAT_SHAPES } from "./hats-rack-costume";
import { TRADE_HAT_SHAPES } from "./hats-rack-trade";

export const RACK_HAT_SHAPES: Record<string, ReactNode> = {
	...CLASSIC_HAT_SHAPES,
	...COSTUME_HAT_SHAPES,
	...TRADE_HAT_SHAPES,
};
