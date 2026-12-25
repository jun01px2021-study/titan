"use client";

// What needs Rafmod in the open mission (#919, #1618): the mission's own line
// with the options behind it, and the mark on a wave.

import { Button } from "@hype/ui/components/button";
import { useState } from "react";

import { type RafmodOption, rafmodOptions } from "@/lib/mvm/rafmod-need";

import { Hint, ToggleField } from "./fields";
import { useMissionScene } from "./mission-scene";
import { FieldLabel } from "./options/field-label";
import { OptionIcon } from "./options/look";
import { RafmodMark } from "./options/rafmod-mark";
import { useStandardOnly } from "./options/use-option-prefs";
import { TOUCH_ROW } from "./touch";

const SHORT_LIST = 5;
const TIP_NAMES = 3;

/** "Wave 1, Spawn 2 and 3 more places" */
function placesLine(places: readonly string[]): string {
	const [first = "", ...rest] = places;
	return rest.length > 0
		? `${first} and ${rest.length} more ${rest.length === 1 ? "place" : "places"}`
		: first;
}

function OptionRow({ option: { places, use } }: { option: RafmodOption }) {
	return (
		<li className="flex min-w-0 items-center gap-2">
			<OptionIcon group={use.group} />
			<span className="grid min-w-0">
				<span className="text-sm">{use.label}</span>
				<span className="truncate text-muted-foreground text-xs">
					{placesLine(places)}
				</span>
			</span>
		</li>
	);
}

/** Yes or no, and why: it follows what the mission uses. */
export function RafmodStatus({
	needsRafmod,
	onChange,
}: {
	needsRafmod: boolean;
	onChange: (needsRafmod: boolean) => void;
}) {
	const [all, setAll] = useState(false);
	const [standardOnly, setStandardOnly] = useStandardOnly();
	const options = rafmodOptions(useMissionScene().rafmod);
	return (
		<section
			className="grid min-w-0 gap-2 rounded-lg bg-tint p-3"
			data-needs-rafmod={needsRafmod}
		>
			<FieldLabel
				group="upgrades"
				hint="Rafmod is a server extension with many more settings. This sets itself when you use one of them, and the .pop says so on its first line."
				label="Needs Rafmod"
				rafmod
			>
				<span className="ml-auto font-medium text-sm">
					{needsRafmod ? "Yes" : "No"}
				</span>
			</FieldLabel>
			{options.length > 0 ? (
				<ul className="grid @md:grid-cols-2 gap-x-4 gap-y-2">
					{(all ? options : options.slice(0, SHORT_LIST)).map((option) => (
						<OptionRow
							key={`${option.use.kind}:${option.use.name}`}
							option={option}
						/>
					))}
				</ul>
			) : null}
			{options.length > SHORT_LIST && !all ? (
				<Button
					className={TOUCH_ROW}
					onClick={() => setAll(true)}
					size="sm"
					variant="ghost"
				>
					Show all {options.length}
				</Button>
			) : null}
			{options.length === 0 && needsRafmod ? (
				<div className="flex flex-wrap items-center justify-between gap-2">
					<Hint>The mission says so, but no setting here needs it.</Hint>
					<Button
						className={TOUCH_ROW}
						onClick={() => onChange(false)}
						size="sm"
						variant="outline"
					>
						Not needed
					</Button>
				</div>
			) : null}
			<ToggleField
				checked={standardOnly}
				group="cloak"
				hint="For a mission that runs on any server. Rafmod options that are already set stay in sight."
				label="Hide Rafmod options"
				onChange={setStandardOnly}
			/>
		</section>
	);
}

/** The mark of a wave that uses something of Rafmod's; nothing otherwise. */
export function WaveRafmodMark({
	inButton = false,
	waveId,
}: {
	/** Inside a button, whose press must stay its own: no explanation. */
	inButton?: boolean;
	waveId: string;
}) {
	const uses = useMissionScene().rafmod.filter((use) => use.waveId === waveId);
	if (uses.length === 0) {
		return null;
	}
	const names = rafmodOptions(uses).map(({ use }) => use.label);
	const more = names.length - TIP_NAMES;
	const list = `${names.slice(0, TIP_NAMES).join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
	return (
		<RafmodMark
			label="Needs Rafmod"
			tip={inButton ? "" : `Needs Rafmod for: ${list}`}
		/>
	);
}
