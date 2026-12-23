"use client";

// The editing tools of the Mission Maker (#1618), always in reach at the top.

import { Button } from "@hype/ui/components/button";
import {
	ClipboardPasteIcon,
	type LucideIcon,
	Redo2Icon,
	Undo2Icon,
} from "lucide-react";

import { Tip } from "./options/tip";
import { TOUCH_ICON } from "./touch";

function Tool({
	disabled,
	icon: Icon,
	label,
	onClick,
	tip,
}: {
	disabled?: boolean;
	icon: LucideIcon;
	label: string;
	onClick: () => void;
	tip: string;
}) {
	return (
		<Tip text={tip}>
			<Button
				aria-label={label}
				className={TOUCH_ICON}
				disabled={disabled}
				onClick={onClick}
				size="icon"
				variant="outline"
			>
				<Icon />
			</Button>
		</Tip>
	);
}

export function EditBar({
	canRedo,
	canUndo,
	onPaste,
	onRedo,
	onUndo,
}: {
	canRedo: boolean;
	canUndo: boolean;
	onPaste: () => void;
	onRedo: () => void;
	onUndo: () => void;
}) {
	return (
		<div
			aria-label="Editing tools"
			className="sticky top-12 z-10 flex flex-wrap items-center gap-1.5 bg-background py-1.5 md:top-0"
			data-edit-bar=""
			role="toolbar"
		>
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
	);
}
