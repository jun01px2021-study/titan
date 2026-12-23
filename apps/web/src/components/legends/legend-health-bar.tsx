import { legendHealthPercent } from "@hype/contracts/legend-health";

import { Num } from "@/components/core/num";

import type { HealTick } from "./legends-fight-heal";

/**
 * A legend's one shared health pool as a bar, with "1,181,306 of 5,000,000"
 * and the share left under it. The same bar on the home boss widget (#861),
 * the Play page's Legend of the day card (#892) and the launcher, so they
 * never drift apart. The fill slides to its new width on each live read and
 * stays still with reduced motion. A fresh heal (#1002, `heal`) shows as a
 * green run from the health before it to the health now, with
 * "+2,000 HP, Repair crew" under the numbers.
 */
export function LegendHealthBar({
	className,
	heal = null,
	health,
	maxHealth,
	name,
}: {
	className?: string;
	/** The newest heal while it is fresh (healTick), else null. */
	heal?: HealTick | null;
	/** Pool left (below 0 reads as 0). */
	health: number;
	maxHealth: number;
	/** The legend's name, for the bar's accessible label. */
	name: string;
}) {
	const left = Math.max(0, health);
	const percent = legendHealthPercent(left, maxHealth);
	return (
		<div className={className}>
			<div
				aria-label={`${name}: health left`}
				aria-valuemax={maxHealth}
				aria-valuemin={0}
				aria-valuenow={Math.min(left, maxHealth)}
				aria-valuetext={`${percent}% health left`}
				className="relative h-3 overflow-hidden rounded-full bg-foreground/10"
				role="progressbar"
			>
				<span
					className="block h-full rounded-full bg-destructive transition-[width] duration-500 motion-reduce:transition-none"
					style={{ width: `${percent}%` }}
				/>
				{heal ? (
					<span
						aria-hidden="true"
						className="fade-in absolute inset-y-0 min-w-1 animate-in rounded-r-full bg-success duration-700 motion-reduce:animate-none"
						key={heal.id}
						style={{
							left: `${heal.from}%`,
							width: `${heal.to - heal.from}%`,
						}}
					/>
				) : null}
			</div>
			<p className="mt-1 flex justify-between gap-2 text-muted-foreground text-xs tabular-nums">
				<span className="truncate">
					<Num value={left} /> of <Num value={maxHealth} />
				</span>
				<b className="text-foreground">{percent}%</b>
			</p>
			{heal ? (
				<p
					className="fade-in mt-0.5 animate-in font-semibold text-success text-xs tabular-nums duration-700 motion-reduce:animate-none"
					key={heal.id}
				>
					{heal.text}
				</p>
			) : null}
		</div>
	);
}
