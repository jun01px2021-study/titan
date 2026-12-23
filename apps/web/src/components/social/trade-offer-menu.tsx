"use client";

// "Send trade offer" in a player's menus (#1738): the profile's "…" menu and
// the right-click player menu. The server says which of On Titan and On Steam
// the viewer may use; the Steam link itself only comes on the click.
import {
	DropdownMenuItem,
	DropdownMenuSeparator,
} from "@hype/ui/components/dropdown-menu";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRightIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import type { MenuAction } from "@/components/core/action-menu";
import { errorMessage } from "@/components/core/use-settings";
import type {
	SteamTradeLink,
	TradeOfferOptions,
} from "@/components/market/types";
import { SteamIcon } from "@/components/site/steam-sign-in-button";
import { useViewerSteamId } from "@/components/social/follow-queries";
import { useInGame } from "@/hooks/use-in-game";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

const HEADING = "Send trade offer";

/** Steam's own trade offer page for the player, in a new tab. */
async function openSteamOffer(steamId: string) {
	// Opened by the click itself: after the answer it would be a blocked popup.
	const tab = window.open("", "_blank");
	if (tab) {
		tab.opener = null;
	}
	try {
		const { url } = await api.get<SteamTradeLink>(
			`/api/market/trades/steam/${steamId}`
		);
		(tab ?? window).location.assign(url);
	} catch (error) {
		tab?.close();
		toast.error(errorMessage(error));
	}
}

/** The rows the viewer may use, for an ActionMenu; none on their own profile. */
export function useTradeOfferActions(steamId: string): MenuAction[] {
	const viewer = useViewerSteamId();
	// In game the Steam link needs the normal sign-in (#1561).
	const inGame = useInGame();
	const { data } = useQuery({
		enabled: Boolean(viewer) && viewer !== steamId,
		queryFn: () =>
			api.get<TradeOfferOptions>(`/api/market/trades/options/${steamId}`),
		queryKey: ["market", "trade-options", steamId],
		staleTime: 0,
	});
	const rows: MenuAction[] = [];
	if (data?.titan && data.partner) {
		rows.push({
			href: `/trading/new?partner=${data.partner}`,
			icon: <ArrowLeftRightIcon />,
			id: "offer-titan",
			label: "On Titan",
		});
	}
	if (data?.steam && !inGame) {
		rows.push({
			icon: <SteamIcon className="size-4" />,
			id: "offer-steam",
			label: "On Steam",
			onSelect: () => openSteamOffer(steamId),
		});
	}
	return rows.map((row, i) =>
		i === 0 ? { ...row, heading: HEADING, section: true } : row
	);
}

/** The same rows in a drop menu (the right-click player menu), or nothing. */
export function TradeOfferMenuItems({ steamId }: { steamId: string }) {
	const actions = useTradeOfferActions(steamId);
	if (actions.length === 0) {
		return null;
	}
	return (
		<>
			<DropdownMenuSeparator />
			<p className="px-1.5 pt-2 pb-1 font-semibold text-muted-foreground text-xs">
				{HEADING}
			</p>
			{actions.map(({ href, icon, id, label, onSelect }) => (
				<DropdownMenuItem
					key={id}
					onClick={onSelect}
					render={
						href ? <Link href={href as Route} prefetch={false} /> : undefined
					}
				>
					{icon} {label}
				</DropdownMenuItem>
			))}
			<DropdownMenuSeparator />
		</>
	);
}
