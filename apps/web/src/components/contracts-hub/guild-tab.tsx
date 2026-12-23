// The Guild tab (#1655): this week's picks of the player's guild, drawn with
// the same cards as the guild page, under the week in three numbers. A player
// is in one guild at a time, so there is one list. Without a guild: the way to
// one.

import type { ContractsHub } from "@hype/contracts/contracts-hub";
import type { GuildContractWeek } from "@hype/contracts/guild-contracts";
import type { MyGuilds } from "@hype/contracts/guilds";
import { buttonVariants } from "@hype/ui/components/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import type { Route } from "next";
import Link from "next/link";

import { Num } from "@/components/core/num";
import { GuildName, guildVars } from "@/components/guilds-hq/parts";

import { GuildPicks } from "./guild-picks";

type OwnGuild = NonNullable<MyGuilds["membership"]>["guild"];

/** The week over all picks: the guild's points, the viewer's, and goals met. */
export function weekTotals({
	contracts,
}: Pick<GuildContractWeek, "contracts">) {
	const totals = { cap: 0, goal: 0, mine: 0, points: 0, reached: 0 };
	for (const one of contracts) {
		totals.cap += one.cap;
		totals.goal += one.goal;
		totals.mine += one.mine?.counted ?? 0;
		totals.points += one.progress;
		totals.reached += one.completed ? 1 : 0;
	}
	return totals;
}

function Total({
	label,
	max,
	value,
}: Record<"max" | "value", number> & { label: string }) {
	return (
		<div className="flex flex-col-reverse gap-1.5 rounded-2xl bg-card px-4 py-3">
			<dt className="text-muted-foreground text-sm">{label}</dt>
			<dd className="font-display font-extrabold text-2xl tabular-nums leading-none">
				<Num value={value} />{" "}
				<span className="text-base text-muted-foreground">
					/ <Num value={max} />
				</span>
			</dd>
		</div>
	);
}

/** This week in three numbers; nothing before the first pick. */
export function GuildWeekTotals({ week }: { week: GuildContractWeek }) {
	if (week.contracts.length === 0) {
		return null;
	}
	const { cap, goal, mine, points, reached } = weekTotals(week);
	return (
		<dl aria-label="This week" className="grid gap-2 sm:grid-cols-3 sm:gap-4">
			<Total label="Guild points this week" max={goal} value={points} />
			<Total
				label="Your points, up to your weekly cap"
				max={cap}
				value={mine}
			/>
			<Total
				label="Contracts at their goal"
				max={week.contracts.length}
				value={reached}
			/>
		</dl>
	);
}

/** The player's guild, with the way to its page, over its contracts. */
export function GuildTab({
	guild,
	hub,
	nowMs,
	week,
}: {
	guild: OwnGuild;
	hub: ContractsHub;
	nowMs: number;
	week: GuildContractWeek;
}) {
	return (
		<div className="space-y-6" style={guildVars(guild.color)}>
			<Link
				className="inline-flex max-w-full hover:underline"
				href={`/guilds/${encodeURIComponent(guild.tag)}` as Route}
			>
				<GuildName flag={guild} />
			</Link>
			<GuildWeekTotals week={week} />
			<GuildPicks
				initial={hub}
				members={guild.memberCount}
				nowMs={nowMs}
				tag={guild.tag}
				week={week}
			/>
		</div>
	);
}

/** In no guild: open invites first, else the guilds that take members. */
export function NoGuildTab({ invites }: { invites: number }) {
	return (
		<Empty className="border border-dashed">
			<EmptyHeader>
				<EmptyTitle>You are not in a guild yet</EmptyTitle>
				<EmptyDescription>
					Officers pick contracts for their guild every week, and every member's
					run counts.
				</EmptyDescription>
			</EmptyHeader>
			<EmptyContent>
				{invites > 0 ? (
					<Link className={buttonVariants({ size: "sm" })} href="/guilds">
						{invites === 1
							? "See your guild invite"
							: `See your ${invites} guild invites`}
					</Link>
				) : null}
				<Link
					className={buttonVariants({
						size: "sm",
						variant: invites > 0 ? "outline" : "default",
					})}
					href={"/guilds/discover" as Route}
				>
					Find a guild
				</Link>
			</EmptyContent>
		</Empty>
	);
}
