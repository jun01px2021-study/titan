import { formatLeft, weekEnd } from "@hype/contracts/guilds-week";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { Num } from "@/components/core/num";
import { formatNumber } from "@/lib/format";
import type { GuildTotals, HqMember } from "../types";
import { ordinal } from "../words";
import { Stat } from "./hero-stats";
import { WeekStrip } from "./week-strip";

/**
 * The four numbers under the guild's name that exist today: its place on the
 * all time board, the XP its members have together, the viewer's own XP (a
 * visitor sees the members) and the time left in the contract week.
 */
export function TotalStats({
	members,
	nowMs,
	seats,
	totals,
	viewerId,
}: {
	members: HqMember[];
	nowMs: number;
	seats: number;
	totals: GuildTotals;
	viewerId: string | undefined;
}) {
	const me = viewerId
		? members.find((m) => m.player.userId === viewerId)
		: undefined;
	const myPlace = me
		? members.filter((m) => m.stats.xp > me.stats.xp).length + 1
		: 0;
	return (
		<div className="mt-6">
			<dl className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
				<Stat
					label="Season rank"
					note={
						totals.of === null
							? "on this season's board"
							: `of ${formatNumber(totals.of)} ${totals.of === 1 ? "guild" : "guilds"}`
					}
				>
					{totals.position === null ? (
						<span className="text-muted-foreground">New</span>
					) : (
						<span>#{formatNumber(totals.position)}</span>
					)}
				</Stat>
				<Stat
					label="Season score"
					note={`${formatNumber(totals.xp)} XP all time`}
				>
					<Num value={totals.seasonScore} />
				</Stat>
				{me ? (
					<Stat label="Your XP" note={`${ordinal(myPlace)} in the guild`}>
						<CurrencyAmount amount={me.stats.xp} currency="xp" />
					</Stat>
				) : (
					<Stat label="Members" note={`of ${seats} seats`}>
						<Num value={members.length} />
					</Stat>
				)}
				<Stat
					label="Week ends in"
					note={<WeekStrip className="max-md:hidden" nowMs={nowMs} />}
				>
					{formatLeft(weekEnd(nowMs) - nowMs)}
				</Stat>
			</dl>
			<WeekStrip
				className="mx-auto mt-5 w-full max-w-64 md:hidden"
				nowMs={nowMs}
			/>
		</div>
	);
}
