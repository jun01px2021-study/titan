import { attributeDiffs, isChanged } from "@hype/contracts/balance/changes";
import {
	BAN,
	type BalanceAttribute,
	isBanned,
	LINE_TEXT,
	lineText,
} from "@hype/contracts/balance/lists";
import { cn } from "@hype/ui/lib/utils";

import { statChange } from "@/lib/balance/stat-words";
import { countLabel } from "@/lib/format";

function Value({ missing, value }: { missing: string; value: string | null }) {
	return value === null ? (
		<span className="text-muted-foreground">{missing}</span>
	) : (
		<span className="tabular-nums">{value}</span>
	);
}

/** Old and new text of a subtitle side by side, with its rows as they are. */
function TextChange({
	after,
	before,
	className,
}: {
	after: string;
	before: string;
	className?: string;
}) {
	return (
		<dl className={cn("grid min-w-0 gap-2 text-sm sm:grid-cols-2", className)}>
			<div className="min-w-0">
				<dt className="py-1 text-muted-foreground text-xs">Old</dt>
				<dd className="whitespace-pre-wrap break-words">{before}</dd>
			</div>
			<div className="min-w-0">
				<dt className="py-1 text-muted-foreground text-xs">New</dt>
				<dd className="whitespace-pre-wrap break-words font-medium">{after}</dd>
			</div>
		</dl>
	);
}

/** Old and new values of a weapon side by side; what stays is only counted. */
export function AttributeChanges({
	after,
	before,
	className,
}: {
	after: readonly BalanceAttribute[];
	before: readonly BalanceAttribute[];
	className?: string;
}) {
	const rows = attributeDiffs(before, after);
	const changed = rows.filter(isChanged);
	const stats = changed.map(statChange);
	const same = rows.length - changed.length;
	if (changed.some(({ name }) => name === BAN.name)) {
		return (
			<p className={cn("text-sm", className)}>
				{isBanned(after)
					? "Allowed until now, banned with this change."
					: "Banned until now, allowed again with this change."}
			</p>
		);
	}
	if (changed.some(({ name }) => name === LINE_TEXT)) {
		return (
			<TextChange
				after={lineText(after)}
				before={lineText(before)}
				className={className}
			/>
		);
	}
	return (
		<div className={cn("min-w-0 text-sm", className)}>
			<table className="w-full table-fixed text-left">
				<thead className="text-muted-foreground text-xs">
					<tr>
						<th className="w-2/5 py-1 pr-2 font-normal">Stat</th>
						<th className="py-1 pr-2 font-normal">Old</th>
						<th className="py-1 font-normal">New</th>
					</tr>
				</thead>
				<tbody>
					{stats.map(({ after: next, before: old, label, name }) => (
						<tr key={name}>
							<th className="break-words py-1 pr-2 align-top font-normal">
								{label}
							</th>
							<td className="break-words py-1 pr-2 align-top">
								<Value missing="Not set" value={old} />
							</td>
							<td className="break-words py-1 align-top font-medium">
								<Value missing="Removed" value={next} />
							</td>
						</tr>
					))}
				</tbody>
			</table>
			{same > 0 ? (
				<p className="mt-1 text-muted-foreground text-xs">
					{countLabel(same, "other stat")} {same === 1 ? "stays" : "stay"} the
					same.
				</p>
			) : null}
		</div>
	);
}
