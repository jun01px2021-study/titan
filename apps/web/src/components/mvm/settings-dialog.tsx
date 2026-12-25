"use client";

// The settings of a squad, a support mission or a template (#1951): a dialog
// over the mission, a drawer on a phone, so the page keeps its length. Its
// name, the way to the one before and after it and its tabs stay in view, and
// the settings scroll below them at one height.

import { Button } from "@hype/ui/components/button";
import {
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import {
	Tabs,
	TabsList,
	TabsScroller,
	TabsTrigger,
} from "@hype/ui/components/tabs";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useRef,
	useState,
} from "react";
import { Tip } from "@/components/mvm/options/tip";
import type { Check } from "@/lib/mvm/mission-checks";
import {
	type SettingsTab,
	type TabInfo,
	tabOfCheck,
} from "@/lib/mvm/settings-tabs";
import { CheckIcon, CheckNotes, looseChecks, worstOf } from "./check-notes";
import { type OptionGroup, OptionIcon } from "./options/look";
import { SettingsTabProvider } from "./settings-tab";
import { TOUCH_ICON } from "./touch";

export interface OpenSettings {
	/** The squad or support mission whose settings are open. */
	id: string | null;
	/** Opens the settings of one, or closes them with null. */
	open: (id: string | null, tab?: SettingsTab) => void;
	/** Goes to what a check is about. */
	show: (check: Check) => void;
	tab: SettingsTab;
}

const nothing = () => undefined;

const OpenContext = createContext<OpenSettings>({
	id: null,
	open: nothing,
	show: nothing,
	tab: "robot",
});

/** Which settings of the mission are open. */
export const OpenSettingsProvider = OpenContext.Provider;

export const useOpenSettings = () => useContext(OpenContext);

/**
 * The open one of a list. While the dialog closes it is still the last one,
 * so the dialog does not empty itself. One that is gone (an undo, a cut)
 * closes it.
 */
export function useShown<T extends { id: string }>(
	items: readonly T[],
	id: string | null,
	onClose: () => void
) {
	const index = items.findIndex((other) => other.id === id);
	const item = items[index];
	const [last, setLast] = useState({ index, item });
	if (item && (item !== last.item || index !== last.index)) {
		setLast({ index, item });
	}
	const isGone = !item && id !== null && last.item?.id === id;
	useEffect(() => {
		if (isGone) {
			onClose();
		}
	}, [isGone, onClose]);
	return { ...(item ? { index, item } : last), open: item !== undefined };
}

/** The line of a list item on the page, to come back to. */
export const lineOf = (piece: string): HTMLElement | null =>
	document.querySelector(
		`[data-piece="${CSS.escape(piece)}"] button[aria-expanded]`
	);

function StepButton({
	disabled,
	label,
	onClick,
	way,
}: {
	disabled: boolean;
	label: string;
	onClick: () => void;
	way: "back" | "on";
}) {
	return (
		<Tip text={label}>
			<Button
				aria-label={label}
				className={TOUCH_ICON}
				disabled={disabled}
				onClick={onClick}
				size="icon-sm"
				variant="outline"
			>
				{way === "back" ? <ChevronLeftIcon /> : <ChevronRightIcon />}
			</Button>
		</Tip>
	);
}

const TAB_GROUPS: Readonly<Record<SettingsTab, OptionGroup>> = {
	advanced: "attributes",
	cosmetics: "cosmetic",
	items: "weapons",
	robot: "robot",
	squad: "spawn",
};

function TabLabel({
	checks,
	count,
	label,
	tab,
}: TabInfo & {
	checks: readonly Check[];
	count: number;
}) {
	const level = worstOf(checks);
	return (
		<>
			<OptionIcon group={label === "Tank" ? "tank" : TAB_GROUPS[tab]} />
			{label}
			{count > 0 ? (
				<span className="rounded-full bg-brand/30 px-1.5 text-xs tabular-nums">
					{count}
					<span className="sr-only"> set</span>
				</span>
			) : null}
			{level ? <CheckIcon level={level} /> : null}
		</>
	);
}

/** The dialog itself, for inside a `Dialog`. */
export function SettingsPanel({
	actions,
	advanced = 0,
	checks = [],
	children,
	count,
	id,
	index,
	line,
	onStep,
	onTab,
	place,
	tab,
	tabs,
	title,
	what,
}: {
	/** Move, copy, delete and the like. */
	actions: ReactNode;
	/** How many settings on the Advanced tab are set. */
	advanced?: number;
	checks?: readonly Check[];
	children: ReactNode;
	count: number;
	id: string;
	index: number;
	/** Where the page goes back to when it closes. */
	line: () => HTMLElement | null;
	onStep: (to: number) => void;
	onTab: (tab: SettingsTab) => void;
	/** "Squad 2 of 5 in this wave." */
	place: string;
	tab: SettingsTab;
	tabs: readonly TabInfo[];
	title: string;
	/** "squad" */
	what: string;
}) {
	const phone = useIsMobile();
	const body = useRef<HTMLDivElement>(null);
	const open = tabs.find((other) => other.tab === tab) ?? tabs[0];
	const shown = open?.tab ?? "robot";
	const checksOn = (on: SettingsTab) =>
		checks.filter((check) => tabOfCheck(check) === on);
	/** A phone scrolls the drawer, a wide screen the part below the tabs. */
	const toTop = () => {
		for (const box of [body.current, body.current?.parentElement]) {
			box?.scrollTo({ top: 0 });
		}
	};
	const step = (to: number) => {
		toTop();
		onStep(to);
	};
	// On a phone the drawer itself takes the focus: focusing the part below
	// the tabs would scroll it, and the drawer would not open at its top.
	const first = () => (phone ? body.current?.parentElement : body.current);
	return (
		<DialogContent
			className="h-[min(46rem,calc(100dvh-4rem))] grid-rows-[auto_minmax(0,1fr)] overflow-hidden sm:max-w-4xl"
			data-settings-dialog=""
			finalFocus={() => {
				const back = line();
				(back?.closest("li") ?? back)?.scrollIntoView({ block: "nearest" });
				return back ?? true;
			}}
			initialFocus={first}
		>
			<DialogHeader className="min-w-0 gap-3">
				<div className="flex min-w-0 items-center gap-2 md:pr-8">
					<div className="flex shrink-0 gap-1">
						<StepButton
							disabled={index <= 0}
							label={`Previous ${what}`}
							onClick={() => step(index - 1)}
							way="back"
						/>
						<StepButton
							disabled={index >= count - 1}
							label={`Next ${what}`}
							onClick={() => step(index + 1)}
							way="on"
						/>
					</div>
					<div className="grid min-w-0 flex-1 gap-1">
						<DialogTitle className="truncate leading-tight">
							{title}
						</DialogTitle>
						<DialogDescription className="truncate text-xs tabular-nums">
							{place}
						</DialogDescription>
					</div>
					{phone ? null : <div className="shrink-0">{actions}</div>}
				</div>
				{tabs.length > 1 ? (
					<Tabs
						className="min-w-0"
						onValueChange={(value) => {
							const next = tabs.find((other) => other.tab === value);
							if (next) {
								toTop();
								onTab(next.tab);
							}
						}}
						value={shown}
					>
						<TabsScroller className="touch-pan-x">
							<TabsList
								aria-label="Settings"
								className="w-max min-w-full group-data-horizontal/tabs:h-9 pointer-coarse:group-data-horizontal/tabs:h-11 max-sm:group-data-horizontal/tabs:h-11 sm:min-w-0"
							>
								{tabs.map(({ label, tab: on }) => (
									<TabsTrigger className="px-3" key={on} value={on}>
										<TabLabel
											checks={checksOn(on)}
											count={on === "advanced" ? advanced : 0}
											label={label}
											tab={on}
										/>
									</TabsTrigger>
								))}
							</TabsList>
						</TabsScroller>
					</Tabs>
				) : null}
			</DialogHeader>
			<div
				aria-label={open?.label}
				className="md:scroll-fade-b min-w-0 outline-none md:-mx-4 md:-mb-4 md:overflow-y-auto md:overscroll-contain md:px-4 md:pt-1 md:pb-6"
				ref={body}
				role="tabpanel"
				tabIndex={-1}
			>
				<div className="@container grid min-w-0 grid-cols-1 gap-5" key={id}>
					{phone ? <div className="flex">{actions}</div> : null}
					<CheckNotes checks={looseChecks(checksOn(shown))} />
					<SettingsTabProvider value={shown}>{children}</SettingsTabProvider>
				</div>
			</div>
		</DialogContent>
	);
}
