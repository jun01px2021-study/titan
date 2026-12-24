// Updates hub demo: the rows of the seeded blog posts, staff events and
// calendar posts, written by the same sync the change streams and the backstop
// job run (rows have no write API), and the seeded patch notes and in-game
// news, moved in as on the live site (#1962). The Steam history is not
// part of the demo seed (it needs Steam); load it with
// `bun src/scripts/updates.ts import` or a handoff export with `seed`.
import { syncHypeRecords } from "../../../services/updates/hype-sync";
import { moveToUpdates } from "../../../services/updates/move";
import type { Seeder } from "../context";

export async function seedUpdates(s: Seeder): Promise<void> {
	const result = await syncHypeRecords();
	const moved = await moveToUpdates({ write: true });
	s.log(
		`updates: ${result.created} created, ${result.updated} updated, ${result.unchanged} unchanged, ${moved.patches.created} patch notes and ${moved.gameNews.created} in-game news items moved in`
	);
}
