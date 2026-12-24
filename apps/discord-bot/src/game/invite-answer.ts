// The Accept and Decline buttons under a guild invite the bot sent as a DM
// (invite-buttons.ts). The website decides; an invite that is settled or gone
// loses its buttons and says what happened, one that is still open keeps them
// and the reason comes as a private reply.
import type { CommandContext } from "../context";
import {
	escapeText,
	type InteractionHandler,
	invoker,
	notice,
	ResponseType,
} from "../interaction";
import { readInviteButton } from "../invite-buttons";

const SETTLED = new Set(["declined", "gone", "joined", "requested"]);

export const inviteAnswer =
	({
		backend,
		notLinked,
	}: Pick<CommandContext, "backend" | "notLinked">): InteractionHandler =>
	async (i, onError) => {
		const pressed = readInviteButton(i.data?.custom_id);
		if (!pressed) {
			return notice("This action is not supported.");
		}
		const me = invoker(i);
		if (!me) {
			return notice("Could not read your Discord account.");
		}
		try {
			// Only ever the caller's own id, taken from the signed interaction.
			const { message, status } = await backend.answerGuildInvite(
				me.id,
				pressed.id,
				pressed.accept
			);
			if (status === "not_linked") {
				return notLinked(
					"Invites go to your account on the site, and your Discord is not linked to one."
				);
			}
			if (!SETTLED.has(status)) {
				return notice(escapeText(message));
			}
			// The first line says who invited them to which guild.
			const [invite] = (i.message?.content ?? "").split("\n");
			return {
				data: {
					allowed_mentions: { parse: [] },
					components: [],
					content: [invite, escapeText(message)].filter(Boolean).join("\n"),
				},
				type: ResponseType.UpdateMessage,
			};
		} catch (err) {
			onError?.(err, "guild invite button");
			return notice("Something went wrong. Try again in a minute.");
		}
	};
