"use client";

import type { ThemeFontPart } from "@hype/contracts/theme-lettering";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import { useState } from "react";

import { fontOf, putFont } from "./font-model";
import { FontPicker } from "./font-picker";
import type { PreviewPlayer } from "./preview-profile";
import type { Designer, Working } from "./use-designer";

const PARTS: readonly { id: ThemeFontPart; name: string }[] = [
	{ id: "head", name: "Name and headings" },
	{ id: "text", name: "Text" },
];
const SAMPLE = "Aa Bb 123";

/** The fonts of the name and headings, and of the text (#1835). */
export function FontsTab({
	designer,
	player,
	working,
}: {
	designer: Designer;
	player: PreviewPlayer;
	working: Working;
}) {
	const [part, setPart] = useState<ThemeFontPart>("head");
	return (
		<div className="space-y-4">
			<ToggleGroup
				aria-label="What the font is for"
				className="w-full"
				onValueChange={([next]) => {
					const found = PARTS.find(({ id }) => id === next);
					if (found) {
						setPart(found.id);
					}
				}}
				spacing={1}
				value={[part]}
			>
				{PARTS.map(({ id, name }) => (
					<ToggleGroupItem
						className="h-11 min-w-0 flex-1 px-1 lg:h-9"
						key={id}
						value={id}
					>
						{name}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
			<FontPicker
				font={fontOf(working.look, part)}
				key={part}
				onFont={(next) => designer.setLook((old) => putFont(old, part, next))}
				part={part}
				words={part === "head" ? player.name : SAMPLE}
			/>
		</div>
	);
}
