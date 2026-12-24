/**
 * The response of /api/social/gifs (#239). Types and limits live in ./gifs
 * (zod-free, for client components).
 */
import { z } from "zod";

export const gifConfigSchema = z.object({
	enabled: z.boolean(),
	key: z
		.string()
		.nullable()
		.describe("The GIF provider's key for browsers; null while GIFs are off."),
});
