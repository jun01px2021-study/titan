// The Accept and Decline buttons of a guild invite sent as a DM. The presence
// service puts them on the message (dm-relay.ts); Discord sends a press to the
// command bot, which reads it back here (game/invite-answer.ts). The button
// holds only the invite's id: who pressed it comes from the signed interaction.

/** A guild invite's id. */
export const INVITE_ID = /^[0-9a-f]{24}$/;
const PRESSED = /^guild-invite:(accept|decline):([0-9a-f]{24})$/;

const GREEN = 3;
const GREY = 2;

const button = (
	label: string,
	style: number,
	action: "accept" | "decline",
	id: string
) => ({
	custom_id: `guild-invite:${action}:${id}`,
	label,
	style,
	type: 2,
});

/** One row with both buttons. */
export const inviteButtons = (id: string) => ({
	components: [
		button("Accept", GREEN, "accept", id),
		button("Decline", GREY, "decline", id),
	],
	type: 1,
});

/** What a pressed button means, or null when it is not one of these. */
export function readInviteButton(
	customId: string | undefined
): { accept: boolean; id: string } | null {
	const [, action, id] = PRESSED.exec(customId ?? "") ?? [];
	return action && id ? { accept: action === "accept", id } : null;
}
