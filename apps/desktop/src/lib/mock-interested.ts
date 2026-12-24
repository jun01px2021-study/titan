// Browser mock of "Interested" on a quiet server
// (src-tauri/src/interested.rs, #1922). Two others are interested in every
// server. See `quiet-favourite` in mock-favorites.ts for a row that has it.
// Scenario: `interested-fails` (a press isn't saved).
import type { InterestedCommands } from "./interested";

type InterestedMock = {
	[K in keyof InterestedCommands]: (
		args: InterestedCommands[K]["args"]
	) => InterestedCommands[K]["result"];
};

const OTHERS = 2;

export function createInterestedMock(
	scenarios: ReadonlySet<string>,
	fail: (code: string, message: string) => Error,
	signedIn: () => boolean
): InterestedMock {
	const pressed = new Set<string>();
	const read = (serverId: string) => {
		const mine = signedIn() && pressed.has(serverId);
		return { count: OTHERS + Number(mine), mine, serverId };
	};
	return {
		server_interest: ({ serverIds }) => serverIds.map(read),
		set_server_interest: ({ on, serverId }) => {
			if (!signedIn()) {
				throw fail("NOT_SIGNED_IN", "Sign in first.");
			}
			if (scenarios.has("interested-fails")) {
				throw fail(
					"NETWORK",
					"Couldn't connect. Check your internet and try again."
				);
			}
			if (on) {
				pressed.add(serverId);
			} else {
				pressed.delete(serverId);
			}
			return read(serverId);
		},
	};
}
