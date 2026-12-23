"use client";

// Squads on their way to another wave (#1618): what the cards need for it,
// the waves to drop on, and the label at the pointer.

import { cn } from "@hype/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import {
	createContext,
	type KeyboardEvent,
	type PointerEvent,
	type RefObject,
	useContext,
} from "react";

import type { Wave } from "@/lib/mvm/mission";

import { NEW_WAVE } from "./use-squad-carry";

interface CarryTools {
	/** Takes hold of a squad, and of the others when it is one of a selection. */
	grab: (id: string, event: PointerEvent<HTMLElement>) => void;
	/** The wave the squads are held over. */
	over: string | null;
	/** Moves a squad to the wave before (-1) or after (1). */
	send: (id: string, step: -1 | 1) => void;
}

const Carry = createContext<CarryTools | null>(null);
export const SquadCarryProvider = Carry.Provider;
export const useSquadCarryTools = () => useContext(Carry);

const STEPS: Readonly<Record<string, -1 | 1>> = {
	ArrowLeft: -1,
	ArrowRight: 1,
};

/** Shift with left or right on a grip sends its squad to the next wave. */
export function useSendKeys(id: string) {
	const tools = useContext(Carry);
	return {
		onKeyDownCapture: (event: KeyboardEvent<HTMLElement>) => {
			const step = event.shiftKey ? STEPS[event.key] : undefined;
			const onGrip =
				event.target instanceof Element && event.target.closest("[data-grip]");
			if (tools && step && onGrip) {
				event.preventDefault();
				event.stopPropagation();
				tools.send(id, step);
			}
		},
	};
}

const dropLook = (over: boolean) =>
	cn(
		"flex h-11 min-w-11 items-center justify-center gap-1 rounded-xl border px-3 text-sm tabular-nums",
		over ? "border-brand bg-brand text-brand-foreground" : "bg-card"
	);

/** The waves over the editing bar while a squad is held, always in reach. */
export function WaveDrops({
	over,
	waveId,
	waves,
}: {
	over: string | null;
	/** The open wave, where the squads are. */
	waveId: string | undefined;
	waves: readonly Wave[];
}) {
	return (
		<div
			aria-hidden
			className="absolute inset-x-0 top-0 flex min-h-full flex-wrap items-center gap-1.5 bg-background py-1.5"
		>
			<span className="px-1 text-muted-foreground text-sm">Drop on wave</span>
			{waves.map(({ id }, i) =>
				id === waveId ? null : (
					<span className={dropLook(over === id)} data-wave-drop={id} key={id}>
						{i + 1}
					</span>
				)
			)}
			<span className={dropLook(over === NEW_WAVE)} data-wave-drop={NEW_WAVE}>
				<PlusIcon className="size-4" />
				New
			</span>
		</div>
	);
}

/** What is held, beside the pointer. */
export function CarryLabel({
	count,
	ref,
}: {
	count: number;
	ref: RefObject<HTMLDivElement | null>;
}) {
	return (
		<div
			aria-hidden
			className="pointer-events-none fixed top-0 left-0 z-50 rounded-lg bg-foreground px-2.5 py-1.5 text-background text-sm shadow-lg"
			ref={ref}
			style={{ translate: "-100vw 0" }}
		>
			{count} squad{count === 1 ? "" : "s"}
		</div>
	);
}
