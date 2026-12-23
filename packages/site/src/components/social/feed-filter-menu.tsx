"use client";

import {
	FEED_FROM,
	FEED_FROM_LABEL,
	FEED_GROUPS,
	FEED_RARITIES,
	type FeedChoice,
	type FeedFrom,
	type FeedGroup,
	type FeedRarity,
	feedChoiceCount,
	RARITY_KINDS,
	rarityLabel,
	switchKinds,
} from "@hype/contracts/feed-kinds";
import {
	BottomSheet,
	SheetBody,
	SheetFooter,
} from "@hype/ui/components/bottom-sheet";
import { Button } from "@hype/ui/components/button";
import { OptionSelect } from "@hype/ui/components/option-select";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@hype/ui/components/popover";
import { Switch } from "@hype/ui/components/switch";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import { cn } from "@hype/ui/lib/utils";
import { ChevronRightIcon, LinkIcon, ShieldIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import {
	type ComponentProps,
	cloneElement,
	type ReactElement,
	useId,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { platform } from "@/lib/platform";
import { toast } from "@/lib/toast";
import type { FeedFilterState } from "./use-feed-filter";

interface FilterMenuProps {
	filter: FeedFilterState;
	/** Offer the way to a guild (phones; wider screens have it in the bar). */
	findGuild: boolean;
	signedIn: boolean;
	trigger: ReactElement<ComponentProps<"button">>;
}

const TITLE = "Filter posts";

const PHONE = "(max-width: 767px)";
const onPhoneChange = (notify: () => void) => {
	const query = window.matchMedia(PHONE);
	query.addEventListener("change", notify);
	return () => query.removeEventListener("change", notify);
};

const ROW =
	"flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg px-2 text-left text-[15px] outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring";
const HEADING = "px-2 pt-2 pb-1.5 font-medium text-muted-foreground text-xs";
const ON =
	"flex-1 bg-tint aria-pressed:bg-brand aria-pressed:text-brand-foreground aria-pressed:hover:bg-brand";

interface PartProps {
	choice: FeedChoice;
	onChange: (next: FeedChoice) => void;
}

/** Everyone, who you follow, or your guild. */
function FromPicker({
	choice,
	guild,
	onChange,
}: PartProps & { guild: boolean }) {
	const id = useId();
	const offered = FEED_FROM.filter(
		(from) => from !== "guild" || guild || choice.from === "guild"
	);
	return (
		<div>
			<p className={HEADING} id={id}>
				From
			</p>
			<ToggleGroup
				aria-labelledby={id}
				className="w-full px-2 pb-1"
				// Pressing the chosen one again keeps it.
				onValueChange={(value) =>
					onChange({
						...choice,
						from: (value[0] as FeedFrom | undefined) ?? choice.from,
					})
				}
				value={[choice.from]}
			>
				{offered.map((from) => (
					<ToggleGroupItem className={ON} key={from} value={from}>
						{FEED_FROM_LABEL[from]}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
		</div>
	);
}

/** One group: a switch for all of it, opened a switch for each kind. */
function GroupRow({
	choice,
	group,
	onChange,
}: PartProps & { group: FeedGroup }) {
	const id = useId();
	const [open, setOpen] = useState(false);
	const kinds: readonly { kind: string; label: string }[] = group.kinds;
	const off = new Set<string>(choice.off);
	const on = kinds.filter(({ kind }) => !off.has(kind)).length;
	return (
		<div>
			<div className="flex items-center gap-2 pr-2">
				<button
					aria-controls={open ? id : undefined}
					aria-expanded={open}
					className={ROW}
					onClick={() => setOpen(!open)}
					type="button"
				>
					<ChevronRightIcon
						aria-hidden="true"
						className={cn(
							"size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none",
							open && "rotate-90"
						)}
					/>
					<span className="min-w-0 flex-1">{group.label}</span>
					{on > 0 && on < kinds.length ? (
						<span className="shrink-0 text-muted-foreground text-xs tabular-nums">
							{on} of {kinds.length}
						</span>
					) : null}
				</button>
				<Switch
					aria-label={group.label}
					checked={on > 0}
					onCheckedChange={(next) =>
						onChange(
							switchKinds(
								choice,
								kinds.map(({ kind }) => kind),
								next
							)
						)
					}
				/>
			</div>
			{open ? (
				<fieldset aria-label={group.label} className="min-w-0 pb-1" id={id}>
					{kinds.map(({ kind, label }) => (
						<label
							className="flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-lg pr-2 pl-8 text-sm hover:bg-accent"
							htmlFor={`${id}-${kind}`}
							key={kind}
						>
							<span className="min-w-0">{label}</span>
							<Switch
								checked={!off.has(kind)}
								id={`${id}-${kind}`}
								onCheckedChange={(next) =>
									onChange(switchKinds(choice, [kind], next))
								}
							/>
						</label>
					))}
				</fieldset>
			) : null}
		</div>
	);
}

const RARITY_OPTIONS = [
	{ label: "Any", value: "" as const },
	...FEED_RARITIES.map((rarity) => ({
		label: `${rarityLabel(rarity)} or better`,
		value: rarity,
	})),
];

/** The smallest rarity of a drop worth a post. */
function RarityPicker({ choice, onChange }: PartProps) {
	const id = useId();
	const unused = RARITY_KINDS.every((kind) => choice.off.includes(kind));
	return (
		<div className="flex items-center gap-3 px-2 py-2">
			<label className="min-w-0 flex-1 text-[15px]" htmlFor={id}>
				Rarity of drops
			</label>
			<div className="w-44 shrink-0">
				<OptionSelect<FeedRarity | "">
					disabled={unused}
					id={id}
					onValueChange={(rarity) =>
						onChange({ ...choice, rarity: rarity || null })
					}
					options={RARITY_OPTIONS}
					value={choice.rarity ?? ""}
				/>
			</div>
		</div>
	);
}

function FilterPanel({
	filter,
	findGuild,
	signedIn,
}: Omit<FilterMenuProps, "trigger">) {
	const { change: onChange, choice } = filter;
	return (
		<>
			{signedIn ? (
				<FromPicker choice={choice} guild={!findGuild} onChange={onChange} />
			) : null}
			<p className={HEADING}>Kinds of posts</p>
			{FEED_GROUPS.map((group) => (
				<GroupRow
					choice={choice}
					group={group}
					key={group.id}
					onChange={onChange}
				/>
			))}
			<RarityPicker choice={choice} onChange={onChange} />
		</>
	);
}

/** Reset and the link; they stay in place when there is nothing to do. */
function FilterActions({ filter }: { filter: FeedFilterState }) {
	const nothing = feedChoiceCount(filter.choice) === 0;
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(
				`${platform().origin()}${filter.shareHref}`
			);
			toast.success("Link copied");
		} catch {
			toast.error("Could not copy the link");
		}
	};
	return (
		<div className="flex items-center justify-between gap-2">
			<Button disabled={nothing} onClick={copy} size="sm" variant="ghost">
				<LinkIcon />
				Copy link
			</Button>
			<Button
				disabled={nothing}
				onClick={filter.reset}
				size="sm"
				variant="outline"
			>
				Reset
			</Button>
		</div>
	);
}

function FilterSheet({ trigger, ...props }: FilterMenuProps) {
	const [open, setOpen] = useState(true);
	const button = useRef<HTMLButtonElement>(null);
	return (
		<>
			{cloneElement(trigger, {
				"aria-expanded": open,
				"aria-haspopup": "dialog",
				onClick: () => setOpen(true),
				ref: button,
			})}
			<BottomSheet
				finalFocus={button}
				onOpenChange={setOpen}
				open={open}
				title={TITLE}
			>
				<SheetBody className="px-2 pb-2">
					<FilterPanel {...props} />
					{props.findGuild ? (
						<Link
							className={`${ROW} font-semibold text-brand-text`}
							href={"/guilds/discover" as Route}
						>
							<ShieldIcon aria-hidden="true" className="size-4" />
							Find a guild
						</Link>
					) : null}
				</SheetBody>
				<SheetFooter>
					<FilterActions filter={props.filter} />
				</SheetFooter>
			</BottomSheet>
		</>
	);
}

function FilterPopover({ trigger, ...props }: FilterMenuProps) {
	return (
		<Popover defaultOpen>
			<PopoverTrigger render={trigger} />
			<PopoverContent
				align="end"
				aria-label={TITLE}
				className="max-h-[min(var(--available-height),36rem)] w-88 gap-0 rounded-xl p-0"
			>
				<div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
					<FilterPanel {...props} />
				</div>
				<div className="p-2">
					<FilterActions filter={props.filter} />
				</div>
			</PopoverContent>
		</Popover>
	);
}

/**
 * What the home feed shows (#1707): whose posts, a switch per group and kind,
 * and from which rarity on. A popover, on phones a drawer. Each change counts
 * at once. A chunk of its own: feed-bar.tsx draws the button and mounts this,
 * open, on its first press (see core/lazy-menu.tsx).
 */
export function FeedFilterMenu(props: FilterMenuProps) {
	const phone = useSyncExternalStore(
		onPhoneChange,
		() => window.matchMedia(PHONE).matches,
		() => false
	);
	return phone ? <FilterSheet {...props} /> : <FilterPopover {...props} />;
}
