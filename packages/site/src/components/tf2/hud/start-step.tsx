"use client";

// Step 1: the HUD's name, a preset to start from, a layout file to open or
// save, and starting over.

import type { HudLayout } from "@hype/tf-hud";
import type { HudDefaults } from "@hype/tf-hud/server";
import { Button } from "@hype/ui/components/button";
import { FileDownIcon, FileUpIcon } from "lucide-react";
import { useRef, useState } from "react";

import { emptyLayout, setName } from "@/lib/tf2/hud/layout";
import { readLayout } from "@/lib/tf2/hud/layout-file";

import { TextField } from "./fields";
import { PresetCards } from "./preset-cards";
import { StepPanel } from "./step-panel";
import { stepNumber } from "./steps";
import type { BuilderState } from "./use-builder-state";

const NAME_MAX = 48;

/** Opens a layout file; says why when the file is not a layout. */
function OpenLayout({ onOpen }: { onOpen: BuilderState["load"] }) {
	const input = useRef<HTMLInputElement>(null);
	const [problem, setProblem] = useState<string>();
	return (
		<>
			<input
				accept=".json,application/json"
				className="hidden"
				onChange={async (event) => {
					const file = event.target.files?.[0];
					event.target.value = "";
					if (!file) {
						return;
					}
					const read = readLayout(await file.text());
					setProblem(read.ok ? undefined : read.error);
					if (read.ok) {
						onOpen(read.layout);
					}
				}}
				ref={input}
				type="file"
			/>
			<Button onClick={() => input.current?.click()} variant="outline">
				<FileUpIcon />
				Open layout
			</Button>
			{problem ? (
				<p className="w-full text-destructive text-sm" role="alert">
					{problem}
				</p>
			) : null}
		</>
	);
}

export function StartStep({
	defaults,
	saveLayout,
	state,
}: {
	defaults: HudDefaults;
	saveLayout: (layout: HudLayout) => void;
	state: BuilderState;
}) {
	const { edit, layout, load } = state;
	return (
		<StepPanel n={stepNumber("Start")} title="Start">
			<TextField
				label="Name"
				maxLength={NAME_MAX}
				onChange={(name) => {
					const trimmed = name.trim();
					if (trimmed) {
						edit((current) => setName(current, trimmed));
					}
				}}
				value={layout.name}
			/>
			<PresetCards defaults={defaults} onPick={load} />
			<div className="flex flex-wrap gap-2">
				<OpenLayout onOpen={load} />
				<Button onClick={() => saveLayout(layout)} variant="outline">
					<FileDownIcon />
					Save layout
				</Button>
				<Button
					className="ml-auto"
					onClick={() => load(emptyLayout())}
					variant="ghost"
				>
					Start over
				</Button>
			</div>
		</StepPanel>
	);
}
