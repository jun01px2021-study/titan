// The Titan+ auto-bump switch of a TF2 listing (#1368), added to the post
// schema of ./tf2-trading.ts. Unset is off, so older posts read the same.
import type { Schema } from "mongoose";

export interface AutoBumpFields {
	/** The owner switched auto-bump on; it runs while they have Titan+. */
	autoBump?: boolean;
}

/** Adds the switch and the index of the job that reads it. */
export function withAutoBump(schema: Schema): void {
	schema.add({ autoBump: { type: Boolean } });
	// Key order matters, so it is built from a list.
	schema.index(
		Object.fromEntries([
			["autoBump", 1],
			["status", 1],
			["bumpedAt", 1],
		]),
		{ partialFilterExpression: { autoBump: true } }
	);
}
