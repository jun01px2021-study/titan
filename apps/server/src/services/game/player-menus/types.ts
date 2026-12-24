// What one in-game menu of a website page is made of (titantf/titan#1954).
import type { PlayerMenuRow } from "@hype/game-contract";

import type { Actor } from "../../workshop/common";
import type { ObjectId } from "../core/types";

/** A player the route found on the calling server. */
export interface MenuPlayer {
	/** Always the role of a player: staff tools are on the website only. */
	actor: Actor;
	steamId: string;
	userId: ObjectId;
}

export type MenuRow = Pick<PlayerMenuRow, "id" | "kind" | "text"> &
	Partial<PlayerMenuRow>;

export interface MenuScreen {
	/** Another page than the one asked for, when that one is gone. */
	page?: string;
	rows: MenuRow[];
	/** Address behind the last row, "Open on the website". */
	site?: string;
	/** Parts above the rows, with an empty line between them; empty ones are left out. */
	text?: string[];
	/** "Daily tasks", or "Daily tasks -> Crates" on a page below it. */
	title: string;
}

export interface MenuAct {
	action: string;
	page: string;
	/** What the player typed in chat, for a `say` row. */
	text: string;
}

export interface PlayerMenu {
	/**
	 * Do what a row says, through the website's own service. Throw its
	 * HttpError: the player reads the message. Returns the chat line, and the
	 * page to show when it is not the one the row was on.
	 */
	act?: (
		player: MenuPlayer,
		input: MenuAct
	) => Promise<{ message: string; page?: string }>;
	/** Only for players who confirmed 18 or older, as its page. */
	adult?: boolean;
	/** `screen` takes "find:<text>" pages: what a player typed after the command. */
	finds?: boolean;
	/** "" is the first page. Throw notFound() for a page that does not exist. */
	screen: (player: MenuPlayer, page: string) => Promise<MenuScreen>;
}
