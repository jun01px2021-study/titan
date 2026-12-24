// What Discord sends and takes, and the small helpers every command builds its
// reply with. Every reply sets allowed_mentions to none and player names go
// through escapeName(), so a name can never ping @everyone or carry a masked
// link.
import { z } from "zod";

import type { CardSpec } from "./cards/frame";
import { cleanName, cleanText, countryCode } from "./text";

/* ------------------------------ Discord types ----------------------------- */

export const InteractionType = {
	Command: 2,
	/** A pressed button (game/invite-answer.ts). */
	MessageComponent: 3,
	ModalSubmit: 5,
	Ping: 1,
} as const;
export const ResponseType = {
	ChannelMessage: 4,
	DeferredChannelMessage: 5,
	/** A form the caller fills in (tickets/modal.ts). */
	Modal: 9,
	Pong: 1,
	/** Replaces the message the pressed button is on. */
	UpdateMessage: 7,
} as const;
const EPHEMERAL = 64;
/** A Discord user id (snowflake). */
export const SNOWFLAKE = /^\d{15,22}$/;

const optionSchema = z.object({
	name: z.string(),
	type: z.number(),
	value: z.unknown().optional(),
});

const discordUser = z.object({ id: z.string().regex(SNOWFLAKE) });

export const interactionSchema = z.object({
	/** For editing the reply through the interaction webhook (cards/deliver.ts). */
	application_id: z.string().max(32).nullish(),
	data: z
		.object({
			/** A sent form only: its fields, which form it is, its files (tickets/modal.ts). */
			components: z.unknown().optional(),
			custom_id: z.string().max(100).optional(),
			/** The command. Empty for a sent form. */
			name: z.string().default(""),
			options: z.array(optionSchema).optional(),
			resolved: z.unknown().optional(),
		})
		.optional(),
	/** The server the command ran in. Absent in a DM. */
	guild_id: z.string().regex(SNOWFLAKE).nullish(),
	/** Discord's id of this interaction, unique per interaction (replay.ts). */
	id: z.string().regex(SNOWFLAKE),
	/** Only in a server. */
	member: z.object({ user: discordUser }).nullish(),
	/** A pressed button only: the message it is on. */
	message: z.object({ content: z.string().default("") }).nullish(),
	/**
	 * The interaction's webhook token: a credential for 15 minutes. Checked
	 * where it is used (cards/deliver.ts) and never logged.
	 */
	token: z.string().max(1000).nullish(),
	type: z.number().int(),
	/** Only outside a server (DMs, group DMs). */
	user: discordUser.nullish(),
});
export type Interaction = z.infer<typeof interactionSchema>;

export interface InteractionResponse {
	/**
	 * An image card to send in place of the embeds (cards/deliver.ts). Never
	 * sent to Discord as is: toWire() drops it.
	 */
	card?: CardSpec;
	data?: {
		allowed_mentions?: { parse: never[] };
		components?: unknown[];
		content?: string;
		/** A form only: its id and title. */
		custom_id?: string;
		embeds?: unknown[];
		flags?: number;
		title?: string;
	};
	type: number;
}

/** The response as Discord takes it. */
export const toWire = (r: InteractionResponse): InteractionResponse =>
	r.data ? { data: r.data, type: r.type } : { type: r.type };

/* --------------------------------- helpers -------------------------------- */

const MARKDOWN_RE = /[\\*_~`|>#[\]()<@:-]/g;

/**
 * Player text as plain Discord text: no markdown, links, mentions, emoji codes
 * or direction overrides.
 */
export function escapeName(name: string): string {
	return escapeText(cleanName(name)) || "Unnamed";
}

const TEXT_MAX = 200;
/** The same for a sentence that holds player text. */
export const escapeText = (text: string) =>
	cleanText(text, TEXT_MAX).replace(MARKDOWN_RE, (ch) => `\\${ch}`);

export const flag = (code: string | null | undefined) => {
	const cc = countryCode(code);
	return cc ? `:flag_${cc}: ` : "";
};

export const reply = (
	body: Omit<NonNullable<InteractionResponse["data"]>, "allowed_mentions">,
	ephemeral = false
): InteractionResponse => ({
	data: {
		allowed_mentions: { parse: [] },
		...body,
		...(ephemeral ? { flags: EPHEMERAL } : {}),
	},
	type: ResponseType.ChannelMessage,
});

export const notice = (content: string) => reply({ content }, true);

/** One row of link buttons (Discord allows five in a row). */
export const linkButtons = (...buttons: [label: string, url: string][]) => ({
	components: buttons.map(([label, url]) => ({
		label,
		style: 5,
		type: 2,
		url,
	})),
	type: 1,
});

export const linkButton = (label: string, url: string) =>
	linkButtons([label, url]);

export function option(i: Interaction, name: string): unknown {
	return i.data?.options?.find((o) => o.name === name)?.value;
}

export const invoker = (i: Interaction) => i.member?.user ?? i.user ?? null;

/** Answer one verified interaction. */
export type InteractionHandler = (
	i: Interaction,
	onError?: (err: unknown, command: string) => void
) => Promise<InteractionResponse>;
