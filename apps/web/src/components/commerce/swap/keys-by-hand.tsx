"use client";

import { Button } from "@hype/ui/components/button";
import { KeyRoundIcon } from "lucide-react";

import { CopyButton } from "@/components/core/copy-button";
import { useMe } from "@/hooks/use-me";

import { assetText } from "./quote";

/**
 * Titan+ for keys on a site without a trade bot: the keys go to the site's
 * Steam trade link and staff credit the months by hand, so there is no order.
 */
export function KeysByHand({
	keys,
	tradeUrl,
}: {
	keys: number;
	tradeUrl: string;
}) {
	const { data: me } = useMe();
	const note = me ? `${me.user.steamId ?? ""} (${me.user.name})` : "";
	return (
		<div className="space-y-3">
			<p className="px-1 text-sm">
				Send exactly {assetText("keys", keys)} and put your SteamID64 and name
				in the message of the trade offer. Staff add your Titan+ by hand.
			</p>
			{me ? (
				<div className="flex items-center gap-2 rounded-lg bg-tint px-3 py-2 text-sm">
					<span className="min-w-0 flex-1 truncate">{note}</span>
					<CopyButton label="Copy trade message" size="icon-xs" value={note} />
				</div>
			) : null}
			<Button
				className="h-11 w-full text-base"
				nativeButton={false}
				render={<a href={tradeUrl} rel="noopener noreferrer" target="_blank" />}
				size="lg"
			>
				<KeyRoundIcon />
				Send trade offer
			</Button>
		</div>
	);
}
