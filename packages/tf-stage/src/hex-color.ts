// A colour as a document or an index stores it. In a file that imports
// nothing of the stage: scene-schema.ts reads the looks, the looks read the
// gold weapons, and those read the skin index, which has colours too. Kept in
// scene-schema.ts, it was asked for before it was made.

import { z } from "zod";

/** A colour as "#rrggbb". */
export const hexColorSchema = z
	.string()
	.regex(/^#[0-9a-f]{6}$/i, "Not a #rrggbb colour");
