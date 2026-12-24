"use client";

import {
	AD_SOURCES,
	type AdEarnings,
	type AdEarningsRow,
	type AdSource,
} from "@hype/contracts/ad-earnings";
import { ChartColumnIcon } from "lucide-react";

import { Num } from "@/components/core/num";
import { formatUtcDate } from "@/lib/utc";

import { EmptyState, StatTile } from "../kit/surface";
import { Amount, EarningsTable, Money } from "./table";
import { earningsLines, filterRows, SOURCE_LABELS, totalsOf } from "./totals";

/** What the counts of our own cover, so an empty day is not read as 0. */
function countedText({ countedSince, from }: AdEarnings): string {
	if (countedSince === null) {
		return "No sponsor line has been counted yet.";
	}
	return countedSince > from
		? `Sponsor lines are counted since ${formatUtcDate(countedSince)}. Earlier days are not known.`
		: "";
}

function SourceTile({
	rows,
	source,
}: {
	rows: readonly AdEarningsRow[];
	source: AdSource;
}) {
	const label = SOURCE_LABELS[source];
	if (rows.length === 0) {
		return (
			<StatTile
				label={label}
				value={<span className="text-lg">None recorded</span>}
			/>
		);
	}
	const { earned, opened, shown } = totalsOf(rows);
	return (
		<StatTile
			hint={
				source === "server" ? (
					"From invoices, on the day they were paid"
				) : (
					<div className="grid grid-cols-2 gap-2">
						<div>
							Shown:{" "}
							<Amount field="shown" source={source} total={shown}>
								{(value) => <Num value={value} />}
							</Amount>
						</div>
						<div>
							Opened:{" "}
							<Amount field="opened" source={source} total={opened}>
								{(value) => <Num value={value} />}
							</Amount>
						</div>
					</div>
				)
			}
			label={label}
			value={
				<div className="text-xl">
					<Amount field="earned" source={source} total={earned}>
						{(value) => <Money value={value} />}
					</Amount>
				</div>
			}
		/>
	);
}

/** The totals per source and the lines under them. */
export function EarningsSummary({
	data,
	place,
	placeName,
	source,
	whole,
}: {
	data: AdEarnings;
	place: string;
	placeName: (place: string) => string;
	source: string;
	whole: boolean;
}) {
	const rows = filterRows(data.rows, { place, source });
	const sources = AD_SOURCES.filter(
		(value) => source === "all" || value === source
	);
	return (
		<>
			<p className="text-muted-foreground text-sm">
				{formatUtcDate(data.from)} to {formatUtcDate(data.to)}, UTC.{" "}
				{countedText(data)}
			</p>
			<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
				{sources.map((value) => (
					<SourceTile
						key={value}
						rows={rows.filter((row) => row.source === value)}
						source={value}
					/>
				))}
			</div>
			{rows.length > 0 ? (
				<EarningsTable
					key={`${data.from} ${place} ${source} ${whole}`}
					lines={earningsLines(rows, whole)}
					placeName={placeName}
					whole={whole}
				/>
			) : (
				<EmptyState
					hint="Days show up once a sponsor line was shown, a sponsored server was paid or a report was typed in."
					icon={ChartColumnIcon}
					title="Nothing recorded for this choice"
				/>
			)}
		</>
	);
}
