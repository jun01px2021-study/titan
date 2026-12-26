import type { PublicBan } from "@hype/contracts/public-bans";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import type { ReactNode } from "react";

import { banWhereLabel } from "@/lib/ban-board";

import { BanIssued, BanLength, BanPlayer, BanType } from "./ban-cells";
import { BanStatusBadge } from "./ban-status-badge";

interface ListProps {
	bans: readonly PublicBan[];
	/** The render time, for "Ends" or "Ended". */
	now: number;
	/** Searched words, marked in the names. */
	words: readonly string[];
}

/** Wide lists: the SourceBans style table. */
function BanTable({ bans, now, words }: ListProps) {
	return (
		<div className="@5xl:block hidden overflow-x-auto rounded-lg bg-tint">
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead>Player</TableHead>
						<TableHead>Type</TableHead>
						<TableHead>Reason</TableHead>
						<TableHead>Issued</TableHead>
						<TableHead>Length</TableHead>
						<TableHead>Where</TableHead>
						<TableHead>Status</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{bans.map((ban) => (
						<TableRow key={ban.id}>
							<TableCell className="max-w-56">
								<BanPlayer ban={ban} words={words} />
							</TableCell>
							<TableCell>
								<BanType type={ban.type} />
							</TableCell>
							<TableCell className="min-w-48 max-w-sm whitespace-normal break-words">
								{ban.reason || (
									<span className="text-muted-foreground">No reason given</span>
								)}
							</TableCell>
							<TableCell>
								<BanIssued ban={ban} />
							</TableCell>
							<TableCell>
								<BanLength ban={ban} now={now} />
							</TableCell>
							<TableCell className="max-w-48 whitespace-normal text-muted-foreground">
								{banWhereLabel(ban)}
							</TableCell>
							<TableCell>
								<BanStatusBadge status={ban.status} />
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</div>
	);
}

/** One label and value of a card. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="min-w-0">
			<dt className="text-muted-foreground text-xs">{label}</dt>
			<dd className="text-sm">{children}</dd>
		</div>
	);
}

/** Phones and tablets: one card per ban. */
function BanCards({ bans, now, words }: ListProps) {
	return (
		<ul className="@5xl:hidden space-y-2">
			{bans.map((ban) => (
				<li className="space-y-2 rounded-lg bg-tint p-3" key={ban.id}>
					<div className="flex items-center justify-between gap-2">
						<BanPlayer ban={ban} words={words} />
						<BanStatusBadge status={ban.status} />
					</div>
					<p className="break-words text-sm">
						{ban.reason || (
							<span className="text-muted-foreground">No reason given</span>
						)}
					</p>
					<dl className="grid @3xl:grid-cols-4 grid-cols-2 gap-x-3 gap-y-2">
						<Fact label="Issued">
							<BanIssued ban={ban} />
						</Fact>
						<Fact label="Length">
							<BanLength ban={ban} now={now} />
						</Fact>
						<Fact label="Type">
							<BanType type={ban.type} />
						</Fact>
						<Fact label="Where">{banWhereLabel(ban)}</Fact>
					</dl>
				</li>
			))}
		</ul>
	);
}

/** The board's bans: a table where all of it fits, cards where it does not. */
export function BanList(props: ListProps) {
	return (
		<div className="@container">
			<BanTable {...props} />
			<BanCards {...props} />
		</div>
	);
}
