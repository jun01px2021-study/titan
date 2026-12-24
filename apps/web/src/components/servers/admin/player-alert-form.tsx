"use client";

import {
	PLAYER_ALERT_HINT,
	playerAlertNumber,
} from "@hype/contracts/servers-limits";

import { ConfigNumberForm } from "./config-number-form";

/** The player count alert of every server without a number of its own (#409). */
export function PlayerAlertForm({
	above,
	queryKey,
}: {
	above: number;
	queryKey: readonly string[];
}) {
	return (
		<ConfigNumberForm
			about="Staff get one Discord message in the tickets channel when a server goes over this many players. The next one comes only after the server dropped below the number."
			hint={PLAYER_ALERT_HINT}
			label="More players than"
			note="0 turns it off. A server can have its own number: Game servers, Edit."
			parse={playerAlertNumber}
			queryKey={queryKey}
			setting="playerAlertAbove"
			title="Player count alert"
			value={above}
		/>
	);
}
