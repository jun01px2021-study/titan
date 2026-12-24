// This week in three numbers over the Guild tab's cards. A file of its own: the
// loading page draws it too, and guild-tab.tsx brings the whole board.
import type { GuildContractWeek } from "@hype/contracts/guild-contracts";

import { Num } from "@/components/core/num";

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
