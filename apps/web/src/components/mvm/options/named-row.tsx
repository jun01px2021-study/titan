"use client";

// One entry of a list whose names the maker picks (#1618): templates, point
// templates, upgrades. Folded it is a picture, its name and what it is; open
// it has its name, copy, delete and its settings.

import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { cn } from "@hype/ui/lib/utils";
import {
	ChevronDownIcon,
	ChevronRightIcon,
	CopyPlusIcon,
	Trash2Icon,
} from "lucide-react";
import { type KeyboardEvent, type ReactNode, useState } from "react";
import { Tip } from "@/components/mvm/options/tip";
import { isSubmitEnter } from "@/lib/keys";
import type { NameKind } from "@/lib/mvm/names/own";
import { TOUCH_ICON, TOUCH_ROW } from "../touch";
import { NameTools } from "./name-field";

/** The name, changed when the box is left or with Enter. */
export function NameBox({
	isTaken,
	kind,
	name,
	onChange,
}: {
	isTaken?: (name: string) => boolean;
	kind?: NameKind;
	name: string;
	onChange: (name: string) => void;
}) {
	const [draft, setDraft] = useState<string | null>(null);
	const next = draft?.trim().replaceAll('"', "'") ?? name;
	const taken = next !== name && Boolean(isTaken?.(next));
	const commit = () => {
		if (next && next !== name && !taken) {
			onChange(next);
		}
		setDraft(null);
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (isSubmitEnter(event)) {
			event.preventDefault();
			commit();
		}
	};
	return (
		<div className="grid min-w-0 flex-1 gap-1">
			<div className="flex min-w-0 items-center gap-1.5">
				<Input
					aria-invalid={taken || undefined}
					aria-label="Name"
					className={cn("min-w-0 flex-1 font-medium", TOUCH_ROW)}
					onBlur={commit}
					onChange={(event) => setDraft(event.target.value)}
					onKeyDown={onKeyDown}
					spellCheck={false}
					value={draft ?? name}
				/>
				{kind ? (
					<NameTools
						kind={kind}
						label="Name"
						onChange={onChange}
						value={name}
					/>
				) : null}
			</div>
			{taken ? (
				<p className="text-destructive text-xs" role="alert">
					Another one has this name already.
				</p>
			) : null}
		</div>
	);
}

/** The picture, the name and what it is, as the button that opens the rest. */
export function NamedLine({
	dialog = false,
	icon,
	name,
	note,
	onClick,
	open,
}: {
	/** The rest opens over the page, not below the line. */
	dialog?: boolean;
	icon: ReactNode;
	name: string;
	note: string;
	onClick: () => void;
	open: boolean;
}) {
	return (
		<button
			aria-expanded={open}
			aria-haspopup={dialog ? "dialog" : undefined}
			className="flex min-h-11 min-w-0 items-center gap-3 rounded-lg p-1 text-left text-sm transition-colors hover:bg-tint focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
			onClick={onClick}
			type="button"
		>
			{icon}
			<span className="grid min-w-0 flex-1 gap-0.5">
				<span className="truncate font-semibold">{name}</span>
				<span className="truncate text-muted-foreground text-xs tabular-nums">
					{note}
				</span>
			</span>
			{dialog ? (
				<ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
			) : (
				<ChevronDownIcon
					className={cn(
						"size-4 shrink-0 text-muted-foreground transition-transform",
						open && "rotate-180"
					)}
				/>
			)}
		</button>
	);
}

export function NamedActions({
	name,
	onDuplicate,
	onRemove,
}: {
	name: string;
	onDuplicate: () => void;
	onRemove: () => void;
}) {
	return (
		<div className="flex shrink-0 gap-1">
			<Tip text="Duplicate">
				<Button
					aria-label={`Duplicate ${name}`}
					className={TOUCH_ICON}
					onClick={onDuplicate}
					size="icon"
					variant="ghost"
				>
					<CopyPlusIcon />
				</Button>
			</Tip>
			<Tip text="Delete">
				<Button
					aria-label={`Delete ${name}`}
					className={TOUCH_ICON}
					onClick={onRemove}
					size="icon"
					variant="ghost"
				>
					<Trash2Icon />
				</Button>
			</Tip>
		</div>
	);
}

export function NamedRow({
	children,
	icon,
	isTaken,
	kind,
	name,
	note,
	onDuplicate,
	onOpenChange,
	onRemove,
	onRename,
	open,
}: {
	children: ReactNode;
	icon: ReactNode;
	/** Whether another entry has a name, where each needs its own. */
	isTaken?: (name: string) => boolean;
	/** The list its names are searched in. */
	kind?: NameKind;
	name: string;
	/** A few words about it, under the name. */
	note: string;
	onDuplicate: () => void;
	onOpenChange: (open: boolean) => void;
	onRemove: () => void;
	onRename: (name: string) => void;
	open: boolean;
}) {
	return (
		<div
			className="grid min-w-0 gap-2 rounded-xl bg-tint p-1.5"
			data-named-row={name}
		>
			<NamedLine
				icon={icon}
				name={name}
				note={note}
				onClick={() => onOpenChange(!open)}
				open={open}
			/>
			{open ? (
				<div className="grid min-w-0 gap-5 px-1 pb-2">
					<div className="flex min-w-0 items-start gap-1">
						<NameBox
							isTaken={isTaken}
							kind={kind}
							name={name}
							onChange={onRename}
						/>
						<NamedActions
							name={name}
							onDuplicate={onDuplicate}
							onRemove={onRemove}
						/>
					</div>
					{children}
				</div>
			) : null}
		</div>
	);
}
