// The routes that wrote patch notes (create, edit, publish and pin) stay and
// answer 403 PATCH_NOTES_ARCHIVED (#1421), so an old staff page or script gets
// a clear reason instead of a 404. The role check still comes first.
import { PATCH_NOTES_ARCHIVED } from "@hype/contracts/release-notes";
import type { MiddlewareHandler } from "hono";
import { z } from "zod";

import { describe } from "../../lib/route-meta";
import { patchNotesArchived } from "../../services/social/patches";

/** Documents a refused route: deprecated, and it never has a success body. */
export const describeArchived = (summary: string) =>
	describe({
		deprecated: true,
		description:
			"Always refused: patch notes are a read-only archive, and new updates are GitHub releases.",
		errors: [{ code: PATCH_NOTES_ARCHIVED, status: 403 }],
		response: z.never(),
		summary,
	});

/** The last handler of a refused route, whatever the body was. */
export const refusePatchWrite: MiddlewareHandler = () =>
	Promise.reject(patchNotesArchived());
