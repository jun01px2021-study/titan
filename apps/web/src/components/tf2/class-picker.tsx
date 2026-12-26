"use client";

// The one class choice of the site (#1912): TF2's nine classes as portraits in
// a row, in TF2's order, with the name of the picked one above. Arrow keys go
// along the row, and the keys 1 to 9 pick a class from anywhere on the page.

import type { TfClass } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { type KeyboardEvent as KeyPress, useEffect, useRef } from "react";

import { isForEditor } from "@/components/mvm/use-edit-keys";
import { Choice } from "@/components/tf2/choice";

import { CLASS_KEYS, classOfKey, stepClass } from "./class-keys";
import { CLASSES, classTitle } from "./classes";

/** A class's portrait, head to belt (`public/art/classes/pick`, see CREDITS.md
 * there). Decorative: the button around it says the class. */
export function ClassPortrait({
	className,
	cls,
}: {
	className?: string;
	cls: TfClass;
}) {
	return (
		// biome-ignore lint/performance/noImgElement: a 6 KB still from public/, drawn at a fixed size.
		<img
			alt=""
			className={cn("block size-full object-cover object-top", className)}
			decoding="async"
			draggable={false}
			height={165}
			src={`/art/classes/pick/${cls}.webp`}
			width={132}
		/>
	);
}

const TILE =
	"group relative aspect-[4/5] overflow-hidden rounded-md sm:rounded-lg";

/** A portrait is a little grey until its class is picked or pointed at. */
const PORTRAIT =
	"opacity-80 saturate-50 transition group-hover:opacity-100 group-hover:saturate-100 group-focus-visible:opacity-100 group-focus-visible:saturate-100 group-aria-pressed:opacity-100 group-aria-pressed:saturate-100 motion-reduce:transition-none";

const COLUMNS = {
	all: "grid-cols-[repeat(10,minmax(0,4.5rem))]",
	nine: "grid-cols-[repeat(9,minmax(0,4.5rem))]",
} as const;

/** Smaller on a phone: a tile is about 30 px wide there. */
const ALL = cn(
	TILE,
	"whitespace-nowrap px-0 font-display font-extrabold text-[11px] uppercase sm:text-[15px]"
);

/** Runs `onPick` for the keys 1 to 9, while the row is on screen. Text boxes,
 * open dialogs and menus keep their keys. */
function useClassKeys(onPick: (cls: TfClass) => void) {
	const row = useRef<HTMLFieldSetElement>(null);
	const live = useRef(onPick);
	useEffect(() => {
		live.current = onPick;
	});
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			const cls = classOfKey(event);
			const shown = Boolean(row.current?.getClientRects().length);
			if (!(cls && shown) || event.repeat || !isForEditor(event)) {
				return;
			}
			event.preventDefault();
			live.current(cls);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);
	return row;
}

export function ClassPicker({
	at,
	className,
	filled = [],
	onAll,
	onPick,
}: {
	/** The picked class, or null for all of them. */
	at: TfClass | null;
	className?: string;
	/** Classes that have something picked: a small dot marks them. */
	filled?: readonly TfClass[];
	/** Puts "All" before the nine. */
	onAll?: () => void;
	onPick: (cls: TfClass) => void;
}) {
	const row = useClassKeys(onPick);

	const onArrow = (event: KeyPress<HTMLButtonElement>) => {
		const step = stepClass(at, event.key, onAll !== undefined);
		if (step === undefined) {
			return;
		}
		event.preventDefault();
		if (step === null) {
			onAll?.();
		} else {
			onPick(step);
		}
		row.current
			?.querySelector<HTMLElement>(`[data-class="${step ?? "all"}"]`)
			?.focus();
	};

	return (
		<fieldset
			aria-label="Class"
			className={cn("min-w-0 space-y-1.5", className)}
			ref={row}
		>
			<p className="font-display font-extrabold text-xl uppercase leading-none">
				{at ? classTitle(at) : "All classes"}
			</p>
			<div
				className={cn(
					"grid gap-0.5 sm:gap-1",
					onAll ? COLUMNS.all : COLUMNS.nine
				)}
			>
				{onAll ? (
					<Choice
						className={ALL}
						data-class="all"
						on={at === null}
						onClick={onAll}
						onKeyDown={onArrow}
					>
						All
					</Choice>
				) : null}
				{CLASSES.map(({ id, name }, index) => {
					const dot = filled.includes(id);
					return (
						<Choice
							aria-label={name}
							className={TILE}
							data-class={id}
							key={id}
							on={id === at}
							onClick={() => onPick(id)}
							onKeyDown={onArrow}
							title={`${name}, key ${CLASS_KEYS[index]}${dot ? ", has items picked" : ""}`}
						>
							<ClassPortrait className={PORTRAIT} cls={id} />
							{dot ? (
								<span
									aria-hidden
									className="absolute top-1 right-1 size-2 rounded-full bg-primary ring-2 ring-card group-aria-pressed:bg-primary-foreground group-aria-pressed:ring-primary"
									data-filled
								/>
							) : null}
						</Choice>
					);
				})}
			</div>
		</fieldset>
	);
}

/** The same row to tick many classes in, with All before them. A class that is
 * not in `can` can't be ticked. */
export function ClassTicks({
	can,
	onChange,
	ticked,
}: {
	can: readonly TfClass[];
	onChange: (ticked: TfClass[]) => void;
	ticked: readonly TfClass[];
}) {
	const all = can.length > 0 && can.every((id) => ticked.includes(id));
	return (
		<fieldset aria-label="Classes" className="min-w-0">
			<div className={cn("grid gap-0.5 sm:gap-1", COLUMNS.all)}>
				<Choice
					className={ALL}
					disabled={can.length === 0}
					on={all}
					onClick={() => onChange(all ? [] : [...can])}
				>
					All
				</Choice>
				{CLASSES.map(({ id, name }) => {
					const on = ticked.includes(id);
					return (
						<Choice
							aria-label={name}
							className={TILE}
							disabled={!can.includes(id)}
							key={id}
							on={on}
							onClick={() =>
								onChange(
									on ? ticked.filter((other) => other !== id) : [...ticked, id]
								)
							}
							title={name}
						>
							<ClassPortrait className={PORTRAIT} cls={id} />
							{on ? (
								<span className="absolute right-0.5 bottom-0.5 rounded-full bg-primary p-0.5 text-primary-foreground">
									<CheckIcon aria-hidden className="size-3" strokeWidth={3} />
								</span>
							) : null}
						</Choice>
					);
				})}
			</div>
		</fieldset>
	);
}
