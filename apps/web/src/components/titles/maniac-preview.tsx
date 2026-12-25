import type { ManiacAdmin, ManiacPreview } from "@hype/contracts/maniac";

import { EmptyState, Panel, PanelTitle } from "@/components/admin/kit/surface";

import { activeTime } from "./maniac-form-model";

const daysText = (days: number) => (days === 1 ? "1 day" : `${days} days`);

function resultText({ given, lowestMinutes, qualified }: ManiacPreview) {
	if (lowestMinutes === null) {
		return "Nobody over the minimum";
	}
	const players = qualified === 1 ? "1 player" : `${qualified} players`;
	return given
		? `${players}, the last with ${activeTime(lowestMinutes)}`
		: `${players} over the minimum, too few`;
}

/** What the saved numbers would give today, title by title. */
export function ManiacPreviewList({ data }: { data: ManiacAdmin }) {
	if (data.titles.length === 0) {
		return (
			<EmptyState
				hint={`${daysText(data.recordedDays)} of active time counted so far.`}
				title="No title has a player over the minimum yet"
			/>
		);
	}
	return (
		<Panel>
			<PanelTitle
				hint={`${daysText(data.recordedDays)} counted so far, so a player needs ${activeTime(data.minimumMinutes)} of active time.`}
				title="With the saved numbers"
			/>
			<ul className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2">
				{data.titles.map((title) => (
					<li
						className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm"
						key={title.id}
					>
						<span className="font-medium">{title.name}</span>
						<span className="text-muted-foreground tabular-nums">
							{resultText(title)}. Held by {title.holders}
						</span>
					</li>
				))}
			</ul>
		</Panel>
	);
}
