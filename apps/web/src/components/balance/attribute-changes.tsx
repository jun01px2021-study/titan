import { attributeDiffs, isChanged } from "@hype/contracts/balance/changes";
import {
	BAN,
	type BalanceAttribute,
	isBanned,
} from "@hype/contracts/balance/lists";
import { cn } from "@hype/ui/lib/utils";

import { countLabel } from "@/lib/format";

function Value({ missing, value }: { missing: string; value: string | null }) {
	return value === null ? (
		<span className="text-muted-foreground">{missing}</span>
	) : (
		<span className="tabular-nums">{value}</span>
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
	return (
		<div className={cn("min-w-0 text-sm", className)}>
			<table className="w-full table-fixed text-left">
				<thead className="text-muted-foreground text-xs">
					<tr>
						<th className="w-1/2 py-1 pr-2 font-normal">Attribute</th>
						<th className="py-1 pr-2 font-normal">Old</th>
						<th className="py-1 font-normal">New</th>
					</tr>
				</thead>
				<tbody>
					{changed.map(({ after: next, before: old, name }) => (
						<tr key={name}>
							<th className="break-words py-1 pr-2 font-normal">{name}</th>
							<td className="py-1 pr-2">
								<Value missing="Not set" value={old} />
							</td>
							<td className="py-1 font-medium">
								<Value missing="Removed" value={next} />
							</td>
						</tr>
					))}
				</tbody>
			</table>
			{same > 0 ? (
				<p className="mt-1 text-muted-foreground text-xs">
					{countLabel(same, "other attribute")} {same === 1 ? "stays" : "stay"}{" "}
					the same.
				</p>
			) : null}
		</div>
	);
}
