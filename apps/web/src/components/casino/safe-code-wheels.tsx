"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import {
	type ClipboardEvent,
	type KeyboardEvent,
	type Ref,
	useEffect,
	useImperativeHandle,
	useRef,
} from "react";
import {
	type CodeEntry,
	goTo,
	pasteCode,
	pressKey,
	readField,
	turnWheel,
	WHEELS,
} from "./safe-code-entry";

/** Works out the next code from the one shown now. */
export type ChangeEntry = (next: (entry: CodeEntry) => CodeEntry) => void;

export interface CodeWheelsHandle {
	/** Puts the keyboard on a wheel (0 to 3). */
	focus: (wheel: number) => void;
}

/** One notch up or down; keyboards use the arrow keys on the wheel itself. */
function Notch({
	by,
	onTurn,
	wheel,
}: {
	by: -1 | 1;
	onTurn: (wheel: number, by: -1 | 1) => void;
	wheel: number;
}) {
	return (
		<Button
			aria-label={`Digit ${wheel + 1} ${by === 1 ? "up" : "down"}`}
			className="hidden h-7 w-full text-muted-foreground md:pointer-fine:inline-flex"
			onClick={() => onTurn(wheel, by)}
			tabIndex={-1}
			type="button"
			variant="ghost"
		>
			{by === 1 ? <ChevronUpIcon /> : <ChevronDownIcon />}
		</Button>
	);
}

/**
 * The code as four wheels with one large digit each. Tab reaches the wheels
 * as one stop; inside, digits type, Backspace goes back, left and right move,
 * up and down turn the digit and a pasted code fills them all. The fields ask
 * phones for no keyboard: those have the keypad on the page.
 */
export function CodeWheels({
	entry,
	onChange,
	ref,
}: {
	entry: CodeEntry;
	onChange: ChangeEntry;
	ref?: Ref<CodeWheelsHandle>;
}) {
	const fields = useRef<(HTMLInputElement | null)[]>([]);

	useImperativeHandle(
		ref,
		() => ({ focus: (wheel) => fields.current[wheel]?.focus() }),
		[]
	);

	// The keyboard follows the code, but only once it is on the wheels.
	useEffect(() => {
		const active = document.activeElement;
		const next = fields.current[entry.at];
		if (
			active instanceof HTMLInputElement &&
			active !== next &&
			fields.current.includes(active)
		) {
			next?.focus();
		}
	}, [entry.at]);

	// Typing and Enter keep working after a click on an arrow.
	const turn = (wheel: number, by: -1 | 1) => {
		onChange((now) => turnWheel(now, wheel, by));
		fields.current[wheel]?.focus();
	};
	const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.ctrlKey || event.metaKey || event.altKey) {
			return;
		}
		const { key } = event;
		if (pressKey(entry, key) === null) {
			return;
		}
		event.preventDefault();
		onChange((now) => pressKey(now, key) ?? now);
	};
	const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
		event.preventDefault();
		const text = event.clipboardData.getData("text");
		onChange((now) => pasteCode(now, text) ?? now);
	};

	return (
		<fieldset className="grid min-w-0 grid-cols-4 gap-2">
			<legend className="sr-only">
				Safe code, 4 digits. The up and down arrow keys turn a digit.
			</legend>
			{WHEELS.map((wheel) => {
				const digit = entry.digits[wheel] ?? null;
				const active = wheel === entry.at;
				return (
					<div className="grid gap-1" key={wheel}>
						<Notch by={1} onTurn={turn} wheel={wheel} />
						<div className="relative">
							<input
								aria-label={`Digit ${wheel + 1} of 4`}
								autoComplete="off"
								className={cn(
									"h-20 w-full cursor-pointer rounded-xl text-center font-display font-semibold text-5xl tabular-nums caret-transparent outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring",
									active ? "bg-tint-strong" : "bg-tint hover:bg-tint-strong"
								)}
								inputMode="none"
								onChange={(event) => {
									const text = event.target.value;
									onChange((now) => readField(goTo(now, wheel), text));
								}}
								onFocus={() => onChange((now) => goTo(now, wheel))}
								onKeyDown={onKeyDown}
								onPaste={onPaste}
								ref={(field) => {
									fields.current[wheel] = field;
								}}
								tabIndex={active ? 0 : -1}
								type="text"
								value={digit ?? ""}
							/>
							{digit === null ? (
								<span
									aria-hidden="true"
									className={cn(
										"pointer-events-none absolute bottom-4 left-1/2 h-1 w-6 -translate-x-1/2 rounded-full",
										active
											? "bg-foreground motion-safe:animate-pulse"
											: "bg-foreground/20"
									)}
								/>
							) : null}
						</div>
						<Notch by={-1} onTurn={turn} wheel={wheel} />
					</div>
				);
			})}
		</fieldset>
	);
}
