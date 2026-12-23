"use client";

// A picker for what a profile features (#1430): choose from what you have and
// put it in order (featured-chosen.tsx), the way the featured stats work
// (#963). A dialog on a computer, a sheet of half the screen on a phone.
import {
	BottomSheet,
	SheetBody,
	SheetFooter,
} from "@hype/ui/components/bottom-sheet";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Input } from "@hype/ui/components/input";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { cn } from "@hype/ui/lib/utils";
import { CheckIcon, PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { Chosen, type FeaturedOption, Words } from "./featured-chosen";

/** With more options than this, a search box shows. */
const SEARCH_FROM = 24;
/** Options drawn at a time: a backpack can hold thousands. */
const PAGE = 60;

const same = (a: readonly string[], b: readonly string[]) =>
	a.length === b.length && a.every((id, i) => id === b[i]);

/** One option: press it to add it to the end, again to take it off. */
function Choice({
	full,
	onToggle,
	option,
	picked,
}: {
	full: boolean;
	onToggle: (option: FeaturedOption) => void;
	option: FeaturedOption;
	picked: boolean;
}) {
	const Mark = picked ? CheckIcon : PlusIcon;
	return (
		<button
			aria-pressed={picked}
			className={cn(
				"flex w-full min-w-0 items-center gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
				picked
					? "bg-muted ring-2 ring-foreground ring-inset"
					: "bg-tint hover:bg-muted disabled:hover:bg-tint"
			)}
			disabled={full && !picked}
			onClick={() => onToggle(option)}
			type="button"
		>
			{option.art}
			<Words option={option} />
			<Mark aria-hidden="true" className="size-4 shrink-0" />
		</button>
	);
}

/** Everything there is to pick, by group, with a search box when it is long. */
function Choices({
	full,
	ids,
	onToggle,
	options,
}: {
	full: boolean;
	ids: readonly string[];
	onToggle: (option: FeaturedOption) => void;
	options: readonly FeaturedOption[];
}) {
	const [search, setSearch] = useState("");
	const [limit, setLimit] = useState(PAGE);
	const words = search.trim().toLowerCase();
	const found = words
		? options.filter(({ group, label }) =>
				`${label} ${group}`.toLowerCase().includes(words)
			)
		: options;
	const drawn = found.slice(0, limit);
	const groups = [...new Set(drawn.map(({ group }) => group))];
	return (
		<div className="space-y-4">
			{options.length > SEARCH_FROM ? (
				<Input
					aria-label="Search"
					onChange={(event) => {
						setSearch(event.target.value);
						setLimit(PAGE);
					}}
					placeholder="Search"
					type="search"
					value={search}
				/>
			) : null}
			{found.length === 0 ? (
				<p className="text-center text-muted-foreground text-sm">
					Nothing matches.
				</p>
			) : null}
			{groups.map((group) => (
				<section aria-label={group} key={group}>
					<h3 className="mb-1.5 font-semibold text-muted-foreground text-xs">
						{group}
					</h3>
					<ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-3 min-[400px]:grid-cols-2">
						{drawn
							.filter((option) => option.group === group)
							.map((option) => (
								<li className="min-w-0" key={option.id}>
									<Choice
										full={full}
										onToggle={onToggle}
										option={option}
										picked={ids.includes(option.id)}
									/>
								</li>
							))}
					</ul>
				</section>
			))}
			{found.length > drawn.length ? (
				<Button
					className="w-full"
					onClick={() => setLimit(limit + PAGE)}
					size="sm"
					variant="outline"
				>
					Show more ({found.length - drawn.length})
				</Button>
			) : null}
		</div>
	);
}

export function FeaturedPicker({
	description,
	empty,
	failed,
	max,
	onOpenChange,
	onRetry,
	onSave,
	open,
	options,
	saved,
	saving,
	title,
}: {
	description: string;
	/** Shown in place of the list when nothing is picked. */
	empty: string;
	/** What you have could not be read. */
	failed: boolean;
	max: number;
	onOpenChange: (open: boolean) => void;
	onRetry: () => void;
	/** Saves the ids in order; none is the automatic set. */
	onSave: (ids: string[]) => void;
	open: boolean;
	/** Everything you can pick; null while it loads. */
	options: readonly FeaturedOption[] | null;
	/** The saved choice; empty: automatic. */
	saved: readonly string[];
	saving: boolean;
	title: string;
}) {
	const phone = useIsMobile();
	// What is being arranged; null: the saved choice.
	const [draft, setDraft] = useState<string[] | null>(null);
	const [said, setSaid] = useState("");
	const [focus, setFocus] = useState<string | null>(null);

	useEffect(() => {
		if (focus) {
			document.getElementById(focus)?.focus();
			setFocus(null);
		}
	}, [focus]);
	// A closed picker forgets what was being arranged.
	useEffect(() => {
		if (!open) {
			setDraft(null);
			setSaid("");
		}
	}, [open]);

	const byId = new Map((options ?? []).map((option) => [option.id, option]));
	const picked = (draft ?? saved).flatMap((id) => byId.get(id) ?? []);
	const ids = picked.map(({ id }) => id);
	const change = (next: string[], text: string, at?: string) => {
		setDraft(next);
		setSaid(text);
		setFocus(at ?? null);
	};
	const toggle = (option: FeaturedOption) => {
		if (ids.includes(option.id)) {
			change(
				ids.filter((id) => id !== option.id),
				`${option.label} removed`
			);
			return;
		}
		change(
			[...ids, option.id],
			`${option.label} added, ${ids.length + 1} of ${max}`
		);
	};

	let body = (
		<p
			aria-busy="true"
			className="py-6 text-center text-muted-foreground text-sm"
		>
			Loading…
		</p>
	);
	if (options) {
		body = (
			<div className="space-y-5">
				<Chosen empty={empty} onChange={change} picked={picked} />
				<Choices
					full={ids.length >= max}
					ids={ids}
					onToggle={toggle}
					options={options}
				/>
				<p aria-live="polite" className="sr-only" role="status">
					{said}
				</p>
			</div>
		);
	} else if (failed) {
		body = (
			<div className="space-y-3 py-6 text-center">
				<p className="text-muted-foreground text-sm">
					This could not be loaded.
				</p>
				<Button onClick={onRetry} size="sm" variant="outline">
					Try again
				</Button>
			</div>
		);
	}

	const busy = saving || !options;
	const footer = (
		<>
			<span className="text-muted-foreground text-sm tabular-nums">
				{ids.length} of {max}
			</span>
			<span className="flex gap-2">
				<Button
					busy={busy}
					disabled={saved.length === 0}
					onClick={() => onSave([])}
					title="Let the site choose"
					variant="ghost"
				>
					Use automatic
				</Button>
				<Button
					busy={busy}
					disabled={ids.length === 0 || same(ids, saved)}
					onClick={() => onSave(ids)}
				>
					Save
				</Button>
			</span>
		</>
	);

	if (phone) {
		return (
			<BottomSheet onOpenChange={onOpenChange} open={open} title={title}>
				<SheetBody className="px-4 py-3">{body}</SheetBody>
				<SheetFooter className="flex items-center justify-between gap-3 px-4">
					{footer}
				</SheetFooter>
			</BottomSheet>
		);
	}
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="gap-4 p-6 sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>{description}</DialogDescription>
				</DialogHeader>
				<div
					className="-m-1 max-h-[min(32rem,65dvh)] overflow-y-auto overscroll-contain p-1"
					data-row-scroll=""
				>
					{body}
				</div>
				<div className="flex items-center justify-between gap-3">{footer}</div>
			</DialogContent>
		</Dialog>
	);
}
