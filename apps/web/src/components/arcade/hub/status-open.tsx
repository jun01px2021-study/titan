"use client";

import type { ArcadeOverview } from "@hype/contracts/arcade-overview";
import { formatGrams } from "@hype/contracts/fishing-rules";

import { oreText } from "@/components/arcade/mine/mine-text";
import { Num } from "@/components/core/num";
import { formatNumberFull } from "@/lib/format";

import { Count, type GameStatus, Unit, Until } from "./status-parts";

type Of<Game extends keyof ArcadeOverview> = NonNullable<ArcadeOverview[Game]>;

const CLAIM_LINE = {
	claimed: "next coin in",
	"pocket-full": "your pocket is full",
	ready: "today's coin is ready",
} as const;

export function dailyStatus({ me, nextResetAt }: Of<"daily">): GameStatus {
	if (!me) {
		return {
			hint: "Sign in for today's free coin.",
			line: (
				<Until
					before="next coin in"
					ended="next coin is ready"
					to={nextResetAt}
				/>
			),
		};
	}
	const next =
		me.claim === "claimed" ? (
			<Until
				before={CLAIM_LINE.claimed}
				ended="your next coin is ready"
				to={nextResetAt}
			/>
		) : (
			<span>{CLAIM_LINE[me.claim]}</span>
		);
	const played = (
		<span>
			{me.played} of {me.games} games played today
		</span>
	);
	if (me.coins > 0) {
		return {
			big: (
				<>
					{me.coins} of {me.maxCoins}
					<Unit>coins to play with</Unit>
				</>
			),
			line: (
				<>
					{next}
					{played}
				</>
			),
		};
	}
	return me.claim === "ready"
		? { hint: "Today's free coin is ready. Pick it up.", line: played }
		: {
				hint: "Your coins are played. Come back tomorrow.",
				line: (
					<>
						{next}
						{played}
					</>
				),
			};
}

export function farmStatus({ me }: Of<"farm">): GameStatus {
	if (!me) {
		return { hint: "Sign in to see your crops." };
	}
	const tank = (
		<span>
			water tank {me.drips} of {me.dripCap}
		</span>
	);
	if (me.ready + me.growing === 0) {
		return { hint: "Nothing planted yet. Plant a crop.", line: tank };
	}
	return {
		big:
			me.ready > 0 ? (
				<>
					<Num value={me.ready} />
					<Unit>ready to harvest</Unit>
				</>
			) : (
				<>
					<Num value={me.growing} />
					<Unit>{me.growing === 1 ? "crop growing" : "crops growing"}</Unit>
				</>
			),
		line: (
			<>
				{me.ready > 0 && me.growing > 0 ? (
					<span>{me.growing} growing</span>
				) : null}
				{me.nextNeeds ? (
					<Count
						n={me.nextNeeds}
						one="drip to the next harvest"
						other="drips to the next harvest"
					/>
				) : null}
				{tank}
			</>
		),
	};
}

export function climbStatus({ best, leader, nextAt }: Of<"climb">): GameStatus {
	const next = (
		<Until before="new tower in" ended="the new tower is open" to={nextAt} />
	);
	if (!(best || leader)) {
		return { hint: "Nobody has climbed today. Be the first.", line: next };
	}
	return {
		big: (
			<>
				Floor {best || leader?.floor}
				<Unit>{best ? "your best today" : "to beat today"}</Unit>
			</>
		),
		line: (
			<>
				{leader ? (
					<span>
						{leader.you
							? "you lead today"
							: `${leader.name} leads${best ? ` with floor ${leader.floor}` : ""}`}
					</span>
				) : null}
				{next}
			</>
		),
	};
}

export function sleighStatus({
	best,
	closesAt,
	mine,
}: Of<"sleigh">): GameStatus {
	const ends = (
		<Until before="ends in" ended="closed until 1 December" to={closesAt} />
	);
	if (!best) {
		return {
			hint: "Nobody has flown today's route. Be the first.",
			line: ends,
		};
	}
	return {
		big: (
			<>
				{formatNumberFull(mine ?? best.score)}
				<Unit>{mine === null ? "to beat today" : "your best today"}</Unit>
			</>
		),
		line: (
			<>
				<span>
					{best.you
						? "you lead today"
						: `${best.name} leads${mine === null ? "" : ` with ${formatNumberFull(best.score)}`}`}
				</span>
				{ends}
			</>
		),
	};
}

export function mineStatus({ me }: Of<"mine">): GameStatus {
	if (!me) {
		return { hint: "Sign in to see your ore." };
	}
	const bars = (
		<span>
			{me.bars} of {me.barsPerDay} bars smelted today
		</span>
	);
	const helpers = me.stopped ? <span>your helpers stand still</span> : null;
	if (me.grains === 0) {
		return {
			hint: "No ore in stock. Hit the rock.",
			line:
				me.bars > 0 || me.stopped ? (
					<>
						{me.bars > 0 ? bars : null}
						{helpers}
					</>
				) : null,
		};
	}
	return {
		big: (
			<>
				{oreText(me.grains)}
				<Unit>ore</Unit>
			</>
		),
		line: (
			<>
				{me.ready > 0 ? (
					<Count
						n={me.ready}
						one="gold bar ready to smelt"
						other="gold bars ready to smelt"
					/>
				) : (
					<MineNext nextPrice={me.nextPrice} weekFull={me.weekFull} />
				)}
				{me.bars > 0 && me.nextPrice !== null ? bars : null}
				{helpers}
			</>
		),
	};
}

/** Why no bar can be smelted now, or what the next one takes. */
function MineNext({
	nextPrice,
	weekFull,
}: {
	nextPrice: number | null;
	weekFull: boolean;
}) {
	if (weekFull) {
		return <span>this week's credits are all paid</span>;
	}
	return nextPrice === null ? (
		<span>all gold bars of today are smelted</span>
	) : (
		<span>next gold bar at {oreText(nextPrice)} ore</span>
	);
}

export function fishingStatus({ best, me, total }: Of<"fishing">): GameStatus {
	const line = (
		<>
			{best ? (
				<span>
					best this week: {best.name}, {formatGrams(best.grams)}
				</span>
			) : (
				<span>nothing on this week's board yet</span>
			)}
			{me && me.basket > 0 ? <span>{me.basket} in your basket</span> : null}
		</>
	);
	if (!me) {
		return { hint: "Sign in to see your catches.", line };
	}
	return me.caught > 0
		? {
				big: (
					<>
						{me.caught} of {total}
						<Unit>caught</Unit>
					</>
				),
				line,
			}
		: { hint: "Nothing caught yet. Cast your line.", line };
}

export function fortuneStatus({ me }: Of<"fortune">): GameStatus {
	if (!me) {
		return { hint: "Sign in to see your spins." };
	}
	const line = (
		<>
			{me.spins === 0 && me.nextSpinAt ? (
				<Until
					before="next spin in"
					ended="a spin is ready"
					to={me.nextSpinAt}
				/>
			) : null}
			{me.bonusReady ? (
				<span>daily bonus ready</span>
			) : (
				<Until
					before="daily bonus in"
					ended="daily bonus ready"
					to={me.bonusAt}
				/>
			)}
			{me.hits > 0 ? (
				<Count
					n={me.hits}
					one="attack or raid on you"
					other="attacks or raids on you"
				/>
			) : null}
		</>
	);
	return me.spins > 0
		? {
				big: (
					<>
						<Num value={me.spins} />
						<Unit>{me.spins === 1 ? "spin left" : "spins left"}</Unit>
					</>
				),
				line,
			}
		: { hint: "No spins left. New ones come by themselves.", line };
}
