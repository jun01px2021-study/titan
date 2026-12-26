"use client";

import type { ReferralWeek } from "@hype/contracts/player-return";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";

import { Num } from "@/components/core/num";
import { formatUtcDate } from "@/lib/utc";

import { Panel } from "../kit/surface";

const FIELDS = ["invited", "paid", "waiting", "closed"] as const;

const FIELD_LABELS: Record<(typeof FIELDS)[number], string> = {
	closed: "No reward",
	invited: "Invited",
	paid: "Rewarded",
	waiting: "Waiting",
};

/** A week with days that are not counted: the first one and this one. */
const partText = ({ days }: ReferralWeek): string | null =>
	days < 7 ? `${days} of 7 days counted` : null;

function Week({ week }: { week: ReferralWeek }) {
	const part = partText(week);
	return (
		<>
			Week of {formatUtcDate(week.week)}
			{part ? (
				<span className="block font-normal text-muted-foreground text-xs">
					{part}
				</span>
			) : null}
		</>
	);
}

/** Players who joined with a friend's link, per week. */
export function ReferralWeeks({ weeks }: { weeks: readonly ReferralWeek[] }) {
	return (
		<Panel className="@container" flush>
			<div className="@2xl:block hidden">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Week</TableHead>
							{FIELDS.map((field) => (
								<TableHead className="text-right" key={field}>
									{FIELD_LABELS[field]}
								</TableHead>
							))}
						</TableRow>
					</TableHeader>
					<TableBody>
						{weeks.map((week) => (
							<TableRow key={week.week}>
								<TableCell>
									<Week week={week} />
								</TableCell>
								{FIELDS.map((field) => (
									<TableCell className="text-right tabular-nums" key={field}>
										<Num value={week[field]} />
									</TableCell>
								))}
							</TableRow>
						))}
					</TableBody>
				</Table>
			</div>
			<ul className="grid @2xl:hidden gap-2 p-2">
				{weeks.map((week) => (
					<li className="space-y-2 rounded-lg bg-tint p-3" key={week.week}>
						<p className="font-medium text-sm">
							<Week week={week} />
						</p>
						<dl className="grid grid-cols-4 gap-2 text-sm tabular-nums">
							{FIELDS.map((field) => (
								<div key={field}>
									<dt className="text-muted-foreground text-xs">
										{FIELD_LABELS[field]}
									</dt>
									<dd>
										<Num value={week[field]} />
									</dd>
								</div>
							))}
						</dl>
					</li>
				))}
			</ul>
		</Panel>
	);
}
