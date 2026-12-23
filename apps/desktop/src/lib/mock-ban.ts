// Browser mock of a banned account (#835). Scenarios, with `signed-in`:
// - `banned`: banned for a week; `ban-permanent`: for good;
// - `ban-lifts`: with either, lifted 25 seconds after the page opened;
// - `ban-lands`: banned while the launcher is open. titan.tf refuses the
//   chat first, and the account carries the ban from then on.
import type { AccountBan } from "./ban";
import type { CommandName } from "./types";

const DAY = 24 * 60 * 60_000;
const LIFTED_AFTER = 25_000;

export function createBanMock(
	scenarios: ReadonlySet<string>,
	fail: (code: string, message: string) => Error
) {
	const opened = Date.now();
	const permanent = scenarios.has("ban-permanent");
	const ban: AccountBan = {
		createdAt: new Date(opened - DAY).toISOString(),
		expiresAt: permanent ? null : new Date(opened + 7 * DAY).toISOString(),
		id: "20417",
		permanent,
		reason: "Using cheats on Titan servers",
	};
	let landed = permanent || scenarios.has("banned");
	const current = () => {
		const lifted =
			scenarios.has("ban-lifts") && Date.now() - opened > LIFTED_AFTER;
		return landed && !lifted ? ban : null;
	};
	return {
		/** The ban the account carries now. */
		current,
		/** Throws what titan.tf answers a banned account. */
		guard: (command: CommandName) => {
			if (!command.startsWith("chat_")) {
				return;
			}
			landed ||= scenarios.has("ban-lands");
			if (current()) {
				throw fail("BANNED", "Your account is banned.");
			}
		},
	};
}
