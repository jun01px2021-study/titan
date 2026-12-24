import {
	REPAIR_RESULTS,
	repairChances,
	repairedDurability,
} from "@hype/contracts/weapon-kits";
import { weaponWearPercent } from "@hype/contracts/weapon-wear";

import type { WearingWeapon } from "./weapon-repair-api";

/** Every result a kit can have on this weapon, its chance and what it gives. */
export function RepairChances({ weapon }: { weapon: WearingWeapon }) {
	const { left, max } = weapon.wear;
	return (
		<table className="w-full text-sm tabular-nums">
			<caption className="sr-only">Chances for this weapon</caption>
			<thead>
				<tr className="text-left text-muted-foreground text-xs">
					<th className="pb-1 font-medium" scope="col">
						Result
					</th>
					<th className="pb-1 text-right font-medium" scope="col">
						Chance
					</th>
					<th className="pb-1 text-right font-medium" scope="col">
						Durability after
					</th>
				</tr>
			</thead>
			<tbody>
				{repairChances(weapon.quality).map(({ chance, outcome }) => {
					const after = repairedDurability(left, max, outcome);
					return (
						<tr className="border-border/60 border-t" key={outcome}>
							<th className="py-1.5 text-left font-medium" scope="row">
								{REPAIR_RESULTS[outcome].label}
							</th>
							<td className="py-1.5 text-right">{chance}%</td>
							<td className="py-1.5 text-right">
								{outcome === "failed"
									? "No change"
									: `${after} of ${max} (${weaponWearPercent(after, max)}%)`}
							</td>
						</tr>
					);
				})}
			</tbody>
		</table>
	);
}
