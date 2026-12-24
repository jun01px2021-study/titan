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

import { GuildName, guildVars } from "@/components/guilds-hq/parts";
import { SectionVisit } from "@/components/site/section-visit";

import { GuildPicks } from "./guild-picks";
import { GuildWeekTotals } from "./guild-week-totals";

type OwnGuild = NonNullable<MyGuilds["membership"]>["guild"];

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
			<SectionVisit section="guild-contracts">
				<GuildPicks
					initial={hub}
					members={guild.memberCount}
					nowMs={nowMs}
					tag={guild.tag}
					week={week}
				/>
			</SectionVisit>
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
