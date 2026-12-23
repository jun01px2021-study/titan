import { Badge } from "@hype/ui/components/badge";
import { cn } from "@hype/ui/lib/utils";
import { ScaleIcon } from "lucide-react";
import { priceLine } from "@/components/casino/stake-price";
import { CreditsIcon } from "@/components/core/currency-icon";
import { Credits } from "@/components/core/num";
import { ItemTile } from "@/components/items/item-tile";
import { PlayerLevel } from "@/components/player/player-level";
import { PlayerAvatar, PlayerName, SideDot } from "./bits";
import { CoinToss } from "./coin-toss";
import { SIDE_LABEL } from "./lib";
import type { CoinflipDetail, ItemView, PlayerCard, Side } from "./types";

/** What the coin announces once it lands (host and spectators learn the result by polling). */
export function coinResultText(
	side: Side,
	participant: string | null | undefined,
	winner: string | null | undefined
): string {
	const joined = participant ? `${participant} joined. ` : "";
	const won = winner ? ` ${winner} won.` : "";
	return `${joined}${SIDE_LABEL[side]} wins.${won}`;
}

function SideColumn({
	label,
	player,
	side,
	value,
	items,
	outcome,
	waitingRange,
}: {
	label: string;
	player: PlayerCard | null;
	side: Side;
	value: number | null;
	items: ItemView[];
	/** Set once the coin has landed. */
	outcome: "win" | "lose" | null;
	waitingRange?: { min: number; max: number };
}) {
	return (
		<div
			className="versus-side flex min-w-0 flex-col items-center gap-2 rounded-2xl bg-muted/40 p-4"
			data-outcome={outcome ?? undefined}
			data-side={side}
		>
			{/* As high as the badge, so nothing moves as the winner shows. */}
			<div className="flex min-h-5 items-center gap-2">
				<p className="text-muted-foreground text-xs uppercase tracking-wide">
					{label}
				</p>
				{outcome === "win" ? (
					<Badge className="arcade-pop-in">Winner</Badge>
				) : null}
			</div>
			<PlayerAvatar player={player} size="lg" />
			<div className="flex min-w-0 max-w-full flex-wrap items-center justify-center gap-2">
				<SideDot side={side} />
				{player ? (
					<>
						<PlayerName player={player} />
						<PlayerLevel steamId={player.steamId} />
					</>
				) : (
					<span className="text-muted-foreground">Waiting…</span>
				)}
			</div>
			{value === null && waitingRange ? (
				<p className="inline-flex items-center gap-1 font-mono text-muted-foreground text-sm tabular-nums">
					<ScaleIcon className="size-3.5" />
					<Credits cents={waitingRange.min} /> –{" "}
					<Credits cents={waitingRange.max} />
				</p>
			) : (
				<p className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums">
					<CreditsIcon className="size-4" />
					<Credits cents={value ?? 0} />
				</p>
			)}
			<div className="flex flex-wrap justify-center gap-1">
				{items.map((item) => (
					<ItemTile
						extra={priceLine(item)}
						item={item}
						key={item.id}
						size={36}
					/>
				))}
			</div>
		</div>
	);
}

const wonBy = (cf: CoinflipDetail, player: PlayerCard | null) =>
	cf.ended && player !== null && cf.winner?.userId === player.userId;

/** Win or lose for a side, or null until the coin has landed. */
function outcomeOf(
	cf: CoinflipDetail,
	player: PlayerCard | null,
	settled: boolean
): "win" | "lose" | null {
	if (!(settled && cf.winner && player)) {
		return null;
	}
	return wonBy(cf, player) ? "win" : "lose";
}

/**
 * Host, coin and participant: side by side at the same height where the card
 * is wide enough, else under each other at full width.
 */
export function Versus({
	cf,
	live,
	settled,
	viewerId,
	onLanded,
	onReplay,
}: {
	cf: CoinflipDetail;
	/** The lobby was open while this page was up. */
	live: boolean;
	/** The coin has landed. */
	settled: boolean;
	viewerId: string | undefined;
	onLanded: () => void;
	onReplay: () => void;
}) {
	// Closed without a flip (cancelled): no coin.
	const coin = !cf.ended || cf.winningSide !== null;
	const viewerWon = viewerId !== undefined && cf.winner?.userId === viewerId;
	return (
		<div className="@container">
			<div
				className={cn(
					"grid gap-3",
					coin
						? "@2xl:grid-cols-[minmax(0,1fr)_14rem_minmax(0,1fr)]"
						: "@2xl:grid-cols-2"
				)}
			>
				<SideColumn
					items={cf.hostItems}
					label="Host"
					outcome={outcomeOf(cf, cf.host, settled)}
					player={cf.host}
					side={cf.hostSide}
					value={cf.hostSum}
				/>
				{coin ? (
					<div className="flex min-w-0 items-center justify-center">
						<CoinToss
							celebrate={live && viewerWon}
							onLanded={onLanded}
							onReplay={onReplay}
							result={
								cf.winningSide
									? coinResultText(
											cf.winningSide,
											cf.participant?.name,
											cf.winner?.name
										)
									: ""
							}
							side={cf.ended ? cf.winningSide : null}
						/>
					</div>
				) : null}
				<SideColumn
					items={cf.participantItems}
					label="Participant"
					outcome={outcomeOf(cf, cf.participant, settled)}
					player={cf.participant}
					side={cf.participantSide}
					value={cf.participant ? cf.participantSum : null}
					waitingRange={cf.joinRange}
				/>
			</div>
		</div>
	);
}
