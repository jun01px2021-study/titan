"use client";

/**
 * /arcade/farm/guilds: guild land. On top the land of the player's own guild,
 * the share of ripe crops that waits for them and today's robot raid, under it
 * every plot of the farm world and the guilds that defend best. The server
 * decides everything; this only asks.
 */
import "./farm-guild-land.css";

import type {
	GuildLandMap,
	GuildLandMine,
} from "@hype/contracts/farm-guild-land";
import { GUILD_LAND } from "@hype/contracts/farm-guild-land-rules";
import type { FarmRaids } from "@hype/contracts/farm-raid";
import { Button, buttonVariants } from "@hype/ui/components/button";
import Link from "next/link";
import type { ReactNode } from "react";

import {
	GetCurrencyButton,
	MissingNote,
} from "@/components/commerce/swap/get-currency-button";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { useMe } from "@/hooks/use-me";
import { formatCredits, formatNumber } from "@/lib/format";

import { GuildLandField } from "./farm-guild-field";
import { GuildLandPlots } from "./farm-guild-map";
import { MyRaids, RaidWeek } from "./farm-guild-raids";
import { useFarmRaids } from "./use-farm-raids";
import {
	useGuildLandActions,
	useGuildLandMap,
	useMyGuildLand,
} from "./use-guild-land";

const usd = (cents: number) => formatCredits(cents, { unit: true });

/** What is missing before the player has land to work on, and the way there. */
function Start({
	action,
	children,
	title,
}: {
	action?: ReactNode;
	children: ReactNode;
	title: string;
}) {
	return (
		<section className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-tint p-4">
			<div className="min-w-0 max-w-prose space-y-1">
				<h2 className="font-semibold text-lg">{title}</h2>
				<p className="text-muted-foreground">{children}</p>
			</div>
			{action}
		</section>
	);
}

/** The player's shares of ripe crops, also of a guild they have left. */
function Waiting({
	busy,
	onCollect,
	waiting,
}: {
	busy: boolean;
	onCollect: () => void;
	waiting: GuildLandMine["waiting"];
}) {
	const { cents, payCents, xp } = waiting;
	if (cents === 0 && xp === 0) {
		return null;
	}
	const nothingNow = payCents === 0 && xp === 0;
	return (
		<Start
			action={
				<Button
					busy={busy}
					className="max-md:min-h-11"
					disabled={nothingNow}
					onClick={onCollect}
					size="lg"
				>
					Collect
				</Button>
			}
			title="Your share is ready"
		>
			{xp > 0
				? `${usd(cents)} and ${formatNumber(xp)} XP for the drips you poured.`
				: `${usd(cents)} for the drips you poured.`}
			{payCents < cents
				? ` This week's farm limit lets you collect ${usd(payCents)} of it now. The rest waits for you.`
				: null}
		</Start>
	);
}

function NoLand({
	credits,
	mine,
}: {
	credits: number | null;
	mine: GuildLandMine;
}) {
	if (!mine.guild) {
		return (
			<Start
				action={
					<Link
						className={buttonVariants({
							className: "max-md:min-h-11",
							size: "lg",
						})}
						href="/guilds"
					>
						Find a guild
					</Link>
				}
				title="You need a guild"
			>
				Guild land belongs to a whole guild. Join one or start your own, then
				grow big crops together.
			</Start>
		);
	}
	const { name } = mine.guild;
	if (!mine.manages) {
		return (
			<Start title={`${name} has no land yet`}>
				The owner or an officer of your guild can buy a free plot below.
			</Start>
		);
	}
	const missing = GUILD_LAND.priceCents - (credits ?? GUILD_LAND.priceCents);
	return (
		<Start
			action={
				missing > 0 ? (
					<div className="space-y-1.5">
						<GetCurrencyButton
							amount={missing}
							className="max-md:min-h-11"
							currency="credits"
							size="lg"
						/>
						<MissingNote amount={missing} currency="credits" />
					</div>
				) : undefined
			}
			title={`${name} has no land yet`}
		>
			Pick a free plot below. It costs {usd(GUILD_LAND.priceCents)} from your
			own balance, with the first week included.
		</Start>
	);
}

function MemberLand({
	initial,
	map,
	raids,
}: {
	initial: GuildLandMine;
	map: GuildLandMap;
	raids: FarmRaids;
}) {
	const { data: mine } = useMyGuildLand(initial);
	const me = useMe();
	const { buy, collect, plant, upkeep, water } = useGuildLandActions();
	const credits = me.data ? me.data.balances.credits : null;
	const { guild, plot } = mine;
	return (
		<>
			<Waiting
				busy={collect.isPending}
				onCollect={() => collect.mutate()}
				waiting={mine.waiting}
			/>
			{plot ? (
				<GuildLandField
					credits={credits}
					land={plot}
					mine={mine}
					onPay={() => upkeep.mutate({ paidUntil: plot.paidUntil })}
					onPlant={(cropId) => plant.mutate({ cropId })}
					onWater={(amount) => water.mutate({ amount })}
					paying={upkeep.isPending}
					planting={plant.isPending ? plant.variables.cropId : null}
					watering={water.isPending ? water.variables.amount : null}
				/>
			) : (
				<NoLand credits={credits} mine={mine} />
			)}
			<MyRaids raids={raids} />
			<GuildLandPlots
				plots={map.plots}
				raids={raids.rows}
				sale={
					guild && mine.manages && !plot
						? {
								affordable:
									credits !== null && credits >= GUILD_LAND.priceCents,
								guild,
								onBuy: (number) => buy.mutate({ number }),
								pending: buy.isPending ? buy.variables.number : null,
							}
						: null
				}
			/>
		</>
	);
}

export function GuildLandView({
	initialMap,
	initialRaids,
	mine,
	path,
}: {
	initialMap: GuildLandMap;
	initialRaids: FarmRaids;
	/** Null for a visitor who is not signed in. */
	mine: GuildLandMine | null;
	path: string;
}) {
	const { data: map } = useGuildLandMap(initialMap);
	const { data: raids } = useFarmRaids(initialRaids);
	if (mine) {
		return (
			<>
				<MemberLand initial={mine} map={map} raids={raids} />
				<RaidWeek raids={raids} />
			</>
		);
	}
	return (
		<>
			<Start
				action={<SteamSignInButton callbackURL={path} />}
				title="Grow together"
			>
				Sign in with Steam to water your guild's crop. Every drip you pour pays
				you once the crop is ripe.
			</Start>
			<GuildLandPlots plots={map.plots} raids={raids.rows} sale={null} />
			<RaidWeek raids={raids} />
		</>
	);
}
