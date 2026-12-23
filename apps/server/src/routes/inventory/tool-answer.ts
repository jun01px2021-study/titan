// The answer of every tool item route (Paint Cans ./paint.ts, Title Resizer
// ./title-size.ts): the changed copy as the inventory shows it now and the
// line for the toast. A changed title's game tag is re-sent.
import type { Context } from "hono";

import { type AppEnv, notFound } from "../../lib/http";
import { inspectItem } from "../../services/inventory/queries";
import { refreshGameTitles } from "../../services/titles/game-tag";
import { me } from "./shared";

/** `PaintItemResult` / `TitleSizeResult` (@hype/contracts inventory). */
export async function toolAnswer(
	c: Context<AppEnv>,
	done: { itemId: string; message: string; title: boolean }
) {
	if (done.title) {
		await refreshGameTitles([me(c).steamId]);
	}
	const user = c.get("user");
	const shown = await inspectItem(
		done.itemId,
		user ? { id: user.id, role: user.role } : null
	);
	if (!shown) {
		throw notFound();
	}
	return { item: shown.item, message: done.message };
}
