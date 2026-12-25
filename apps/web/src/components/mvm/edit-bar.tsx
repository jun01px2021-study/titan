"use client";

// The editing tools of the Mission Maker (#1618), always in reach at the top.
// While squads are being selected, what can be done to them comes with it; a
// phone then shows only that.

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import {
	CheckIcon,
	ClipboardPasteIcon,
	KeyboardIcon,
	ListChecksIcon,
	Redo2Icon,
	Undo2Icon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Tip } from "@/components/mvm/options/tip";
import { Tool } from "./edit-tool";
import { TOUCH_ROW } from "./touch";

export function EditBar({
	canRedo,
	canSelect,
	canUndo,
	children,
	drops,
	onHelp,
	onPaste,
	onRedo,
	onSelect,
	onUndo,
	randomize,
	selecting,
}: {
	canRedo: boolean;
	canSelect: boolean;
	canUndo: boolean;
	/** What can be done to the selected squads. */
	children: ReactNode;
	/** The waves to drop on, over the tools while a squad is held. */
	drops: ReactNode;
	/** Shows the keyboard shortcuts. */
	onHelp: () => void;
	onPaste: () => void;
	onRedo: () => void;
	/** Starts selecting squads, or ends it. */
	onSelect: () => void;
	onUndo: () => void;
	/** The dice (#1660). */
	randomize: ReactNode;
	selecting: boolean;
}) {
	return (
		<div
			aria-label="Editing tools"
			className="sticky top-12 z-10 flex flex-wrap items-center gap-1.5 bg-background py-1.5 md:top-0"
			data-edit-bar=""
			role="toolbar"
		>
			<div className={cn("flex gap-1.5", selecting && "max-sm:hidden")}>
				<Tool
					disabled={!canUndo}
					icon={Undo2Icon}
					label="Undo"
					onClick={onUndo}
					tip="Undo (Ctrl+Z)"
				/>
				<Tool
					disabled={!canRedo}
					icon={Redo2Icon}
					label="Redo"
					onClick={onRedo}
					tip="Redo (Ctrl+Shift+Z)"
				/>
				<Tool
					icon={ClipboardPasteIcon}
					label="Paste"
					onClick={onPaste}
					tip="Paste waves, squads or support missions (Ctrl+V). Blocks from a .pop file work too."
				/>
			</div>
			<div className={cn(selecting && "max-sm:hidden")}>{randomize}</div>
			<Tip text="Select squads to move, copy or delete them together. Ctrl+click and Shift+click a squad work too.">
				<Button
					className={TOUCH_ROW}
					data-select-toggle=""
					disabled={!(canSelect || selecting)}
					onClick={onSelect}
					variant={selecting ? "secondary" : "outline"}
				>
					{selecting ? (
						<CheckIcon data-icon="inline-start" />
					) : (
						<ListChecksIcon data-icon="inline-start" />
					)}
					{selecting ? "Done" : "Select"}
				</Button>
			</Tip>
			{selecting ? (
				children
			) : (
				// A phone has the room for one row, and no keyboard.
				<div className="max-sm:hidden">
					<Tool
						icon={KeyboardIcon}
						label="Keyboard shortcuts"
						onClick={onHelp}
						tip="Keyboard shortcuts (?)"
					/>
				</div>
			)}
			{drops}
		</div>
	);
}
