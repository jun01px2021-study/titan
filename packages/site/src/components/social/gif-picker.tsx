"use client";

import { GIF_QUERY_MAX } from "@hype/contracts/gifs";
import { Input } from "@hype/ui/components/input";
import { PopoverTitle } from "@hype/ui/components/popover";
import { PopoverSheet } from "@hype/ui/components/popover-sheet";
import { SheetBody, SheetFooter } from "@hype/ui/components/sheet-parts";
import {
	type KeyboardEvent,
	type ReactElement,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";

import { isSubmitEnter } from "@/lib/keys";
import { type Gif, gifCustomer, shareGif } from "@/lib/klipy";

import { GifResults } from "./gif-results";
import type { OnGif } from "./gif-tool";

/** A search starts when the typing pauses this long. */
const PAUSE_MS = 350;

/** KLIPY's terms ask for its name in the search field and beside its GIFs. */
const SEARCH = "Search KLIPY";
const CREDIT = (
	<p className="text-center text-muted-foreground text-xs">Powered by KLIPY</p>
);

/** What the picker shows, mounted only while it is open. */
function GifBrowser({
	gifKey,
	onPick,
	sheet,
}: {
	gifKey: string;
	onPick: (gif: Gif, q: string) => void;
	sheet: boolean;
}) {
	const [typed, setTyped] = useState("");
	const [q, setQ] = useState("");
	const field = useRef<HTMLInputElement>(null);
	const results = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const timer = setTimeout(() => setQ(typed.trim()), PAUSE_MS);
		return () => clearTimeout(timer);
	}, [typed]);

	const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.nativeEvent.isComposing) {
			return;
		}
		if (isSubmitEnter(event)) {
			event.preventDefault();
			setQ(typed.trim());
		} else if (event.key === "ArrowDown") {
			const first = results.current?.querySelector<HTMLElement>("[data-gif]");
			if (first) {
				event.preventDefault();
				first.focus();
			}
		}
	};

	const search = (
		<Input
			aria-label={SEARCH}
			autoComplete="off"
			className={sheet ? "h-10" : undefined}
			enterKeyHint="search"
			maxLength={GIF_QUERY_MAX}
			onChange={(event) => setTyped(event.target.value)}
			onKeyDown={onKeyDown}
			placeholder={SEARCH}
			ref={field}
			type="search"
			value={typed}
		/>
	);
	const grid = (
		<div ref={results}>
			<GifResults
				gifKey={gifKey}
				// A new search starts at its top.
				key={q}
				onPick={(gif) => onPick(gif, q)}
				onTop={() => field.current?.focus()}
				q={q}
				roomy={sheet}
			/>
		</div>
	);
	return sheet ? (
		<>
			<div className="shrink-0 px-3 pb-2">{search}</div>
			<SheetBody className="px-2.5">{grid}</SheetBody>
			<SheetFooter>{CREDIT}</SheetFooter>
		</>
	) : (
		<>
			{search}
			<div
				className="-mx-0.5 min-h-0 flex-1 overflow-y-auto overscroll-contain"
				data-gif-scroll=""
			>
				{grid}
			</div>
			{CREDIT}
		</>
	);
}

/**
 * The GIF picker of posts and comments (#239): a popover, on a phone a drawer.
 * Loaded and mounted, open, on the button's first press (gif-tool.tsx). A
 * picked GIF goes into the draft as a link to KLIPY's file, and KLIPY hears of
 * it once it is posted.
 */
export function GifPicker({
	gifKey,
	label,
	onOpenChange,
	onPick,
	title,
	trigger,
}: {
	gifKey: string;
	label: ReactNode;
	onOpenChange?: (open: boolean) => void;
	onPick: OnGif;
	title: string;
	trigger: ReactElement;
}) {
	const [open, setOpen] = useState(true);
	// Also as it mounts, open: the composer keeps its tools in view meanwhile.
	useEffect(() => {
		onOpenChange?.(open);
	}, [onOpenChange, open]);

	const pick = ({ slug, url }: Gif, q: string) => {
		setOpen(false);
		onPick(
			url,
			slug
				? () => shareGif({ customer: gifCustomer(), key: gifKey, q, slug })
				: undefined
		);
	};
	return (
		<PopoverSheet
			align="start"
			className="h-[min(26rem,var(--available-height))] w-88 gap-2 rounded-xl p-2"
			collisionPadding={8}
			label={label}
			onOpenChange={setOpen}
			open={open}
			title={title}
			trigger={trigger}
		>
			{(sheet) => (
				<>
					{sheet ? null : (
						<PopoverTitle className="sr-only">{title}</PopoverTitle>
					)}
					<GifBrowser gifKey={gifKey} onPick={pick} sheet={sheet} />
				</>
			)}
		</PopoverSheet>
	);
}
