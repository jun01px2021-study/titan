// The objectives of a campaign step that asks for several things (#248): each
// with its own count under the step, and with its rules in the step preview.
import { cn } from "@hype/ui/lib/utils";
import { CheckIcon } from "lucide-react";

import { Num } from "@/components/core/num";

import type { HubChallenge } from "../types";
import { stepRuleNotes } from "./step-rules";

const headOf = (c: HubChallenge) =>
	c.completion === "any" ? "Do any one of these" : "Do all of these";

/** The objectives as lines for the step preview's Rules list. */
export function objectiveNotes(c: HubChallenge): string[] {
	return (c.objectives ?? []).map((o, n) => {
		const rules = stepRuleNotes(o.rules);
		return `${n + 1}. ${o.name}${rules.length > 0 ? ` (${rules.join(", ")})` : ""}`;
	});
}

/** Progress per objective. Spans only, as the row is a button. */
export function StepObjectives({ challenge }: { challenge: HubChallenge }) {
	const { objectives } = challenge;
	if (!objectives) {
		return null;
	}
	return (
		<span className="block space-y-1 pt-0.5 text-[13px] leading-5">
			<span className="block text-muted-foreground">{headOf(challenge)}</span>
			{objectives.map((o, n) => {
				const done = o.progress >= o.goal;
				return (
					<span
						className="flex items-baseline justify-between gap-3"
						// biome-ignore lint/suspicious/noArrayIndexKey: the place in the list is what names an objective
						key={n}
					>
						<span className={cn("min-w-0", done && "text-muted-foreground")}>
							{o.name}
						</span>
						{done ? (
							<span className="inline-flex shrink-0 items-center gap-1 text-success">
								<CheckIcon aria-hidden="true" className="size-3.5" />
								Done
							</span>
						) : (
							<span className="shrink-0 tabular-nums">
								<Num value={o.progress} />
								<span className="text-muted-foreground">
									/<Num value={o.goal} />
								</span>
							</span>
						)}
					</span>
				);
			})}
		</span>
	);
}
