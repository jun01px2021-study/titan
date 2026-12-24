import {
	countedRoleLevel,
	ROLE_LEVELS,
	roleLevelNeed,
} from "@hype/contracts/role-levels";
import { cn } from "@hype/ui/lib/utils";

import { StaffLevelBadge } from "@/components/progression/staff-level-badge";
import { formatNumberFull } from "@/lib/format";

const newcomers = (count: number) =>
	`${formatNumberFull(count)} ${count === 1 ? "newcomer" : "newcomers"}`;

/** What the next level needs. A level set by staff can be above the count. */
function NextLevel({ count, level }: { count: number; level: number }) {
	const next = ROLE_LEVELS.helper.steps[level];
	if (!next?.need) {
		return (
			<p className="text-muted-foreground text-sm">
				You have the highest helper level.
			</p>
		);
	}
	const missing = Math.max(1, next.need - count);
	const from =
		countedRoleLevel("helper", count) === level
			? (ROLE_LEVELS.helper.steps[level - 1]?.need ?? 0)
			: 0;
	const share = (count - from) / Math.max(1, next.need - from);
	return (
		<div className="space-y-1.5">
			<div
				aria-hidden="true"
				className="h-1.5 overflow-hidden rounded-full bg-tint-strong"
			>
				<div
					className="h-full rounded-full bg-brand"
					style={{ width: `${Math.round(Math.min(1, share) * 100)}%` }}
				/>
			</div>
			<p className="text-muted-foreground text-sm tabular-nums">
				{newcomers(missing)} more to {next.name}, helper level {next.level}
			</p>
		</div>
	);
}

/** Your own helper level, the next one, and all five. */
export function LevelCard({ count, level }: { count: number; level: number }) {
	const current = ROLE_LEVELS.helper.steps[level - 1];
	return (
		<section
			aria-labelledby="helper-level-heading"
			className="space-y-4 rounded-xl bg-card p-4 sm:p-5"
		>
			<div className="flex items-center gap-4">
				{level > 0 ? (
					<StaffLevelBadge decorative kind="helper" level={level} size={64} />
				) : null}
				<div className="min-w-0 flex-1 space-y-2">
					<h2
						className="font-display font-extrabold text-xl uppercase"
						id="helper-level-heading"
					>
						{current
							? `${current.name}, helper level ${level}`
							: "No helper level yet"}
					</h2>
					<p className="text-sm">
						{count === 0
							? "No newcomer has thanked you yet."
							: `Thanked by ${newcomers(count)}.`}
					</p>
					<NextLevel count={count} level={level} />
				</div>
			</div>
			<ol className="grid gap-2 sm:grid-cols-5">
				{ROLE_LEVELS.helper.steps.map((step) => (
					<li
						aria-current={step.level === level ? "true" : undefined}
						className={cn(
							"flex items-center gap-3 rounded-lg p-2 sm:flex-col sm:text-center",
							step.level === level ? "bg-brand/15" : "bg-tint"
						)}
						key={step.level}
					>
						<StaffLevelBadge
							className={step.level > level ? "opacity-60" : undefined}
							decorative
							kind="helper"
							level={step.level}
							size={36}
						/>
						<span className="min-w-0">
							<span className="block font-medium text-sm">{step.name}</span>
							<span className="block text-muted-foreground text-xs">
								{roleLevelNeed("helper", step.level)}
							</span>
						</span>
					</li>
				))}
			</ol>
		</section>
	);
}
