import {
	type CommunityOvertime,
	nextOvertimeStage,
	overtimeNextText,
	overtimePercent,
} from "@hype/contracts/community-overtime";
import { fullNumber } from "@hype/contracts/number-format";

/**
 * The bar after a met goal (#1970), as on the site's card: it runs to the last
 * stage, with a notch where each stage before it is reached.
 */
export function LiveOvertime({ overtime }: { overtime: CommunityOvertime }) {
	const percent = overtimePercent(overtime);
	const text = overtimeNextText(overtime);
	const last = overtime.stages.at(-1)?.points ?? 0;
	const target = nextOvertimeStage(overtime)?.points ?? last;
	return (
		<div className="mt-3 rounded-xl bg-foreground/[0.06] p-3">
			<p className="flex justify-between gap-2 text-xs tabular-nums">
				<b>Overtime</b>
				<span className="text-muted-foreground">
					{fullNumber(overtime.points)} of {fullNumber(target)}
				</span>
			</p>
			<div
				aria-label="Overtime"
				aria-valuemax={100}
				aria-valuemin={0}
				aria-valuenow={Math.floor(percent)}
				aria-valuetext={`${fullNumber(overtime.points)} points. ${text}`}
				className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-foreground/10"
				role="progressbar"
			>
				<span
					className="ln-live-accent block h-full rounded-full transition-[width] duration-500"
					style={{ width: `${percent}%` }}
				/>
				{overtime.stages.slice(0, -1).map((stage) => (
					<span
						className="absolute inset-y-0 w-0.5 bg-card"
						key={stage.stage}
						style={{ left: `${(stage.points / last) * 100}%` }}
					/>
				))}
			</div>
			<p className="mt-2 text-xs">{text}</p>
		</div>
	);
}
