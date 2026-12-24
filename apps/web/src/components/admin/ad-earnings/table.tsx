"use client";

import type { AdMoney, AdSource } from "@hype/contracts/ad-earnings";
import { Button } from "@hype/ui/components/button";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import { type ReactNode, useState } from "react";

import { Num } from "@/components/core/num";
import { countLabel, formatMoney } from "@/lib/format";
import { formatUtcDate } from "@/lib/utc";

import { Panel } from "../kit/surface";
import {
	type EarningsLine,
	missingText,
	SOURCE_LABELS,
	type Total,
} from "./totals";

const PAGE = 100;

/** Money of each currency on its own: they are never added together. */
export function Money({ value }: { value: readonly AdMoney[] }) {
	return value.map(({ cents, currency }) => (
		<span className="block" key={currency}>
			{formatMoney(cents / 100, currency)}
		</span>
	));
}

/** A number, or why there is none, and on how many days it is missing. */
export function Amount<T>({
	children,
	field,
	source,
	total,
}: {
	children: (value: T) => ReactNode;
	field: "earned" | "opened" | "shown";
	source: AdSource;
	total: Total<T>;
}) {
	if (total.value === null) {
		return (
			<span className="text-muted-foreground">
				{missingText(source, field)}
			</span>
		);
	}
	return (
		<>
			{children(total.value)}
			{total.missing > 0 ? (
				<span className="block text-muted-foreground text-xs">
					{countLabel(total.missing, "day")} not known
				</span>
			) : null}
		</>
	);
}

const drawCount = (value: number) => <Num value={value} />;

function LineAmount({
	field,
	line,
}: {
	field: "earned" | "opened" | "shown";
	line: EarningsLine;
}) {
	return field === "earned" ? (
		<Amount field={field} source={line.source} total={line.earned}>
			{(value) => <Money value={value} />}
		</Amount>
	) : (
		<Amount field={field} source={line.source} total={line[field]}>
			{drawCount}
		</Amount>
	);
}

interface LinesProps {
	lines: readonly EarningsLine[];
	placeName: (place: string) => string;
	/** One line for the whole period: no day to show. */
	whole: boolean;
}

function Rows({ lines, placeName, whole }: LinesProps) {
	return (
		<Table>
			<TableHeader>
				<TableRow>
					{whole ? null : <TableHead>Day</TableHead>}
					<TableHead>Source</TableHead>
					<TableHead>Place</TableHead>
					<TableHead>Network</TableHead>
					<TableHead className="text-right">Shown</TableHead>
					<TableHead className="text-right">Opened</TableHead>
					<TableHead className="text-right">Earned</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{lines.map((line) => (
					<TableRow key={line.key}>
						{whole ? null : <TableCell>{formatUtcDate(line.day)}</TableCell>}
						<TableCell>{SOURCE_LABELS[line.source]}</TableCell>
						<TableCell className="max-w-72 truncate">
							{placeName(line.place)}
						</TableCell>
						<TableCell>{line.payer}</TableCell>
						{(["shown", "opened", "earned"] as const).map((field) => (
							<TableCell className="text-right tabular-nums" key={field}>
								<LineAmount field={field} line={line} />
							</TableCell>
						))}
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}

const FIELD_LABELS = {
	earned: "Earned",
	opened: "Opened",
	shown: "Shown",
} as const;

function Cards({ lines, placeName }: LinesProps) {
	return (
		<ul className="grid gap-2 p-2">
			{lines.map((line) => (
				<li className="space-y-2 rounded-lg bg-tint p-3" key={line.key}>
					<div className="text-sm">
						<p className="font-medium">{SOURCE_LABELS[line.source]}</p>
						<p className="break-words text-muted-foreground text-xs">
							{[formatUtcDate(line.day), placeName(line.place), line.payer]
								.filter(Boolean)
								.join(", ")}
						</p>
					</div>
					<dl className="grid grid-cols-3 gap-2 text-sm tabular-nums">
						{(["shown", "opened", "earned"] as const).map((field) => (
							<div key={field}>
								<dt className="text-muted-foreground text-xs">
									{FIELD_LABELS[field]}
								</dt>
								<dd>
									<LineAmount field={field} line={line} />
								</dd>
							</div>
						))}
					</dl>
				</li>
			))}
		</ul>
	);
}

/**
 * Shown, opened and earned per line (titantf/titan#953): a table where the
 * page is wide enough for it, else cards, so nothing scrolls sideways.
 */
export function EarningsTable(props: LinesProps) {
	const { lines } = props;
	const [limit, setLimit] = useState(PAGE);
	const left = lines.length - limit;
	const page = { ...props, lines: lines.slice(0, limit) };
	return (
		<Panel className="@container" flush>
			<div className="@4xl:block hidden">
				<Rows {...page} />
			</div>
			<div className="@4xl:hidden">
				<Cards {...page} />
			</div>
			{left > 0 ? (
				<div className="flex justify-center p-3">
					<Button
						className="h-10 px-4"
						onClick={() => setLimit(limit + PAGE)}
						variant="secondary"
					>
						Show more ({left} left)
					</Button>
				</div>
			) : null}
		</Panel>
	);
}
