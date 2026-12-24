import { MILEAGE, mileageDay } from "@hype/contracts/mileage";
import type { MileageSummary } from "@hype/contracts/mileage-api";
import { Progress } from "@hype/ui/components/progress";
import { CakeIcon, CalendarCheckIcon, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Num } from "@/components/core/num";
import { SIDE_TITLE } from "@/components/site/section-title";
import { countLabel, formatDayUtc, formatNumberFull } from "@/lib/format";

import { nextReward } from "./use-mileage";

/** The way to the next look; nothing once every look left can be claimed. */
function NextLook({ summary }: { summary: MileageSummary }) {
	const next = nextReward(summary);
	if (!next) {
		return null;
	}
	const missing = next.cost - summary.balance;
	return (
		<div className="space-y-2">
			<Progress
				aria-label="Mileage for the next look"
				className="[&_[data-slot=progress-track]]:h-2"
				value={Math.floor((summary.balance / next.cost) * 100)}
			/>
			<p className="flex flex-wrap justify-between gap-x-3 text-sm">
				<span className="font-medium">
					{formatNumberFull(summary.balance)} of {formatNumberFull(next.cost)}
				</span>
				<span className="text-muted-foreground">
					{formatNumberFull(missing)} more for the next look
				</span>
			</p>
		</div>
	);
}

/** What today still needs, in a line. */
function todayLine({ minutes, paid }: MileageSummary["today"]): string {
	if (mileageDay(new Date()) < MILEAGE.startDay) {
		return `Days count from ${formatDayUtc(MILEAGE.startDay)} on.`;
	}
	if (paid) {
		return "Today is counted. The next day starts at 00:00 UTC.";
	}
	const left = Math.max(1, MILEAGE.dayMinutes - minutes);
	return `Play ${countLabel(left, "more minute")} today to count it.`;
}

function anniversaryLine(anniversary: MileageSummary["anniversary"]): string {
	if (!anniversary) {
		return "We do not know the day you joined, so there is no date to celebrate.";
	}
	const { day, open, points, years } = anniversary;
	const what = `${formatNumberFull(points)} for ${countLabel(years, "year")}`;
	return open
		? `Now: play a day and get ${what}.`
		: `Next: ${what}, on ${formatDayUtc(day)}.`;
}

function Way({
	amount,
	children,
	icon: Icon,
	title,
}: {
	amount: string;
	children: ReactNode;
	icon: LucideIcon;
	title: string;
}) {
	return (
		<li className="flex gap-3">
			<span className="grid size-10 shrink-0 place-items-center rounded-lg bg-tint">
				<Icon aria-hidden="true" className="size-5" />
			</span>
			<div className="min-w-0 flex-1 space-y-1">
				<h3 className="flex flex-wrap justify-between gap-x-3 font-medium text-sm">
					<span>{title}</span>
					<span className="tabular-nums">{amount}</span>
				</h3>
				<p className="text-muted-foreground text-sm">{children}</p>
			</div>
		</li>
	);
}

/** The top of the page: the balance, and the two ways to earn. */
export function MileageBalance({ summary }: { summary: MileageSummary }) {
	return (
		<div className="grid gap-4 lg:grid-cols-2">
			<section
				aria-label="Your Mileage"
				className="flex flex-col justify-center gap-4 rounded-xl bg-card p-5 sm:p-6"
			>
				<p className="flex flex-wrap items-baseline gap-x-2">
					<span className="font-display font-extrabold text-6xl tabular-nums leading-none">
						<Num value={summary.balance} />
					</span>
					<span className="text-lg text-muted-foreground">Mileage</span>
				</p>
				<NextLook summary={summary} />
				<p className="flex flex-wrap gap-x-4 text-muted-foreground text-sm">
					<span>
						Earned <Num value={summary.earned} />
					</span>
					<span>
						Spent <Num value={summary.spent} />
					</span>
				</p>
			</section>
			<section
				aria-labelledby="earn-heading"
				className="space-y-4 rounded-xl bg-card p-5 sm:p-6"
			>
				<h2 className={SIDE_TITLE} id="earn-heading">
					How you earn it
				</h2>
				<ul className="space-y-4">
					<Way
						amount={`+${MILEAGE.dayPoints} a day`}
						icon={CalendarCheckIcon}
						title={`Play ${MILEAGE.dayMinutes} minutes in a day`}
					>
						{todayLine(summary.today)}
					</Way>
					<Way
						amount={`+${MILEAGE.anniversaryPerYear} a year with us`}
						icon={CakeIcon}
						title="Your Titan anniversary"
					>
						{anniversaryLine(summary.anniversary)}
					</Way>
				</ul>
				<p className="text-muted-foreground text-xs">
					Time on Red or Blu counts, time away does not. Buying something never
					gives Mileage, and it is not the Titan+ loyalty crest.
				</p>
			</section>
		</div>
	);
}
