/**
 * The raid on the row of the player's guild, above the daily challenge: how
 * far its defenders are, and the button to join them.
 */
import type { FarmRaids } from "@hype/contracts/farm-raid";
import { RAID } from "@hype/contracts/farm-raid-rules";
import { Progress } from "@hype/ui/components/progress";
import type { ReactNode } from "react";

import { CurrencyText } from "@/components/core/currency-amount";
import { ResetClock } from "@/components/core/reset-clock";
import { countLabel, formatCredits } from "@/lib/format";

const reward = `${formatCredits(RAID.rewardCents, { unit: true })} and ${countLabel(RAID.rewardSeeds, "seed")}`;

export function DefenceRaid({
	children,
	raids,
}: {
	children: ReactNode;
	raids: FarmRaids;
}) {
	const { me, rows } = raids;
	const raid = me?.canDefend && rows.find(({ row }) => row === me.row);
	if (!(me && raid)) {
		return null;
	}
	const earned = me.waves >= RAID.minWaves;
	return (
		<section aria-labelledby="defence-raid-title" className="fd-challenge">
			<div className="space-y-1.5">
				<h2 className="fd-title" id="defence-raid-title">
					{raid.held
						? `Row ${raid.row} is safe today`
						: `Robots attack row ${raid.row}`}
				</h2>
				<p>
					{raid.held
						? `Your guild's row held.${earned ? "" : " You can still earn the reward."}`
						: `Hold ${raid.goal} waves together with everyone on your guild's row.`}
				</p>
				{earned ? (
					<p className="fd-soft">
						You held enough waves for <CurrencyText>{reward}</CurrencyText>
						{raid.held ? "." : " once the row holds."}
					</p>
				) : (
					<p className="fd-soft">
						Hold {RAID.minWaves} waves or more in one run before <ResetClock />{" "}
						and you get <CurrencyText>{reward}</CurrencyText> once the row
						holds. Your best run of the day counts.
					</p>
				)}
			</div>
			<div className="space-y-1.5">
				<Progress
					aria-label={`Waves held on row ${raid.row}`}
					className="fd-raid-bar"
					value={Math.min(100, (raid.waves / raid.goal) * 100)}
				/>
				<p className="fd-soft">
					{raid.waves} of {raid.goal} waves held.
					{me.waves > 0
						? ` Your best run today: ${countLabel(me.waves, "wave")}.`
						: null}
				</p>
			</div>
			<div className="fd-actions">{children}</div>
		</section>
	);
}
