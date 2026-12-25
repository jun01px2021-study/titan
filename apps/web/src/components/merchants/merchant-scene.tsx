"use client";

// A merchant on his page: the 3D merc (a button: click to talk, hover to
// turn him your way) and his speech bubble. In low performance mode he is a
// picture, with a small button beside him for the 3D one. Each has one hidden gesture that
// changes his look until it is done again, remembered across pages:
// - the Quartermaster: five quick clicks (he takes out his Shotgun),
// - the Broker: press and hold (he puts on his BLU disguise),
// - the Handler: a double click (he gets out the Jarate),
// - the Vaultkeeper: a double click, a knock (he puts on the Fists of Steel).

import type { Merchant, MerchantId } from "@hype/contracts/merchants";
import { cn } from "@hype/ui/lib/utils";
import {
	type KeyboardEvent,
	type PointerEvent,
	useEffect,
	useRef,
	useState,
} from "react";

import { CurrencyText } from "@/components/core/currency-amount";
import { ShowIn3dButton } from "@/components/site/show-in-3d";
import { MercStill } from "@/components/tf2/merc-still";
import { useStill3d } from "@/hooks/use-lite";
import { useUsable } from "@/hooks/use-usable";
import type { MerchantNews } from "./merchant-events";
import { readMemory } from "./merchant-memory";
import {
	MerchantStage,
	type MerchantStageHandle,
	type MerchantStance,
} from "./merchant-stage";
import { createVoice, type MerchantVoice } from "./merchant-voice";

type EggGesture = "double" | "hold" | "taps";

const GESTURES: Record<MerchantId, EggGesture> = {
	broker: "hold",
	handler: "double",
	quartermaster: "taps",
	vaultkeeper: "double",
};
const TAPS = 5;
const TAPS_MS = 2500;
const DOUBLE_MS = 350;
const HOLD_MS = 1200;
const PRESS_KEYS = new Set(["Enter", " "]);

interface Said {
	n: number;
	text: string;
}

/** A press and hold: its timer, and whether it fired (no click after it). */
interface Hold {
	fired: boolean;
	timer: number;
}

/** What he says, in a bubble that points at him. */
function Bubble({
	compact,
	name,
	text,
}: {
	compact: boolean;
	name: string;
	text: string;
}) {
	return (
		<p
			className={cn(
				"motion-safe:fade-in-0 motion-safe:zoom-in-95 relative rounded-2xl bg-card px-3 text-card-foreground text-sm leading-snug shadow-sm motion-safe:animate-in sm:px-4 sm:py-3 sm:text-base",
				compact ? "py-1" : "py-2"
			)}
		>
			<span
				aria-hidden="true"
				className="absolute top-1/2 -left-1.5 size-3 -translate-y-1/2 rotate-45 bg-card"
			/>
			<span
				className={cn(
					"font-display font-extrabold text-muted-foreground text-xs uppercase tracking-wide",
					compact ? "mr-1.5 sm:mr-0 sm:block" : "block"
				)}
			>
				{name}
			</span>
			<CurrencyText>{text}</CurrencyText>
		</p>
	);
}

/** The width of his box: all of it where he stands alone. */
function boxWidth(alone: boolean, compact: boolean): string {
	if (alone) {
		return "w-full";
	}
	return compact ? "w-16 sm:w-36" : "w-24 sm:w-36";
}

export function MerchantScene({
	compact = false,
	merchant,
	news,
	onSay,
	stance,
	topic,
}: {
	/** Smaller on a phone, for a band that leaves the page its first screen. */
	compact?: boolean;
	merchant: Merchant;
	/** What the page's data gives him to say; null while it loads. */
	news: readonly MerchantNews[] | null;
	/** Set where the page shows his words itself: he then has no bubble. */
	onSay?: (text: string) => void;
	/** How he stands here, when it is not his usual look. */
	stance?: MerchantStance;
	/** The page he talks about, when he stands above several. */
	topic?: string;
}) {
	const gesture = GESTURES[merchant.id];
	const { hold: held, offer, show } = useStill3d();
	// His 3D is heavy: a weak device is found before it loads, not after.
	const usable = useUsable();
	const still = held || !usable;
	const [said, setSaid] = useState<Said | null>(null);
	const [egg, setEgg] = useState(() => readMemory(merchant.id).egg);
	const voice = useRef<MerchantVoice | null>(null);
	const stage = useRef<MerchantStageHandle | null>(null);
	const taps = useRef<number[]>([]);
	const hold = useRef<Hold>({ fired: false, timer: 0 });
	const tell = useRef(onSay);
	tell.current = onSay;
	const alone = onSay !== undefined;

	useEffect(() => {
		const next = createVoice(merchant, (text) => {
			tell.current?.(text);
			setSaid((prev) => ({ n: (prev?.n ?? 0) + 1, text }));
		});
		voice.current = next;
		next.greet();
		const pressing = hold.current;
		return () => {
			next.dispose();
			voice.current = null;
			window.clearTimeout(pressing.timer);
		};
	}, [merchant]);

	useEffect(() => {
		voice.current?.hear(news, topic);
	}, [news, topic]);

	const toggleEgg = () => {
		const on = !egg;
		setEgg(on);
		voice.current?.egg(on);
		stage.current?.spin();
	};

	const onClick = () => {
		if (hold.current.fired) {
			hold.current.fired = false;
			return;
		}
		const now = performance.now();
		const recent = [...taps.current.filter((at) => now - at < TAPS_MS), now];
		const previous = recent.at(-2);
		const eggNow =
			(gesture === "taps" && recent.length >= TAPS) ||
			(gesture === "double" &&
				previous !== undefined &&
				now - previous < DOUBLE_MS);
		taps.current = eggNow ? [] : recent;
		if (eggNow) {
			toggleEgg();
			return;
		}
		stage.current?.spin();
		voice.current?.click(news ?? []);
	};

	const startHold = () => {
		if (gesture !== "hold") {
			return;
		}
		window.clearTimeout(hold.current.timer);
		hold.current.fired = false;
		hold.current.timer = window.setTimeout(() => {
			hold.current.fired = true;
			toggleEgg();
		}, HOLD_MS);
	};
	const endHold = () => window.clearTimeout(hold.current.timer);

	const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
		if (!PRESS_KEYS.has(event.key)) {
			return;
		}
		if (event.repeat) {
			// A held key is one press, not a click per repeat.
			event.preventDefault();
			return;
		}
		startHold();
	};
	const onPointerEnter = (event: PointerEvent<HTMLButtonElement>) => {
		if (event.pointerType === "mouse") {
			stage.current?.face(true);
			voice.current?.hover();
		}
	};
	const onPointerLeave = () => {
		endHold();
		stage.current?.face(false);
	};

	return (
		<div className="flex h-full items-center gap-2 sm:gap-4">
			<div className={cn("relative h-full shrink-0", alone && "w-full")}>
				<button
					aria-label={`Talk to ${merchant.name}`}
					className={cn(
						"h-full cursor-pointer touch-manipulation select-none rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring",
						boxWidth(alone, compact)
					)}
					onBlur={() => stage.current?.face(false)}
					onClick={onClick}
					onContextMenu={(event) => {
						if (gesture === "hold") {
							event.preventDefault();
						}
					}}
					onFocus={() => stage.current?.face(true)}
					onKeyDown={onKeyDown}
					onKeyUp={endHold}
					onPointerCancel={endHold}
					onPointerDown={startHold}
					onPointerEnter={onPointerEnter}
					onPointerLeave={onPointerLeave}
					onPointerUp={endHold}
					type="button"
				>
					{still ? (
						<MercStill
							cls={merchant.class}
							team={(egg ? merchant.look.egg.team : null) ?? merchant.look.team}
						/>
					) : null}
					{still ? null : (
						<MerchantStage
							egg={egg}
							merchant={merchant}
							ref={stage}
							stance={stance}
						/>
					)}
				</button>
				{offer ? (
					<ShowIn3dButton
						className="top-auto right-0 bottom-0 left-auto"
						compact
						onClick={show}
					/>
				) : null}
			</div>
			{alone ? null : (
				<div
					className="max-h-full min-w-0 max-w-xl flex-1 overflow-y-auto py-1 pl-2"
					role="status"
				>
					{said ? (
						<Bubble
							compact={compact}
							key={said.n}
							name={merchant.name}
							text={said.text}
						/>
					) : null}
				</div>
			)}
		</div>
	);
}
