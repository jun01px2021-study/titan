"use client";

import { Button } from "@hype/ui/components/button";
import { DeleteIcon, DicesIcon } from "lucide-react";
import type { ComponentProps } from "react";

const KEYS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

function Key(props: ComponentProps<typeof Button>) {
	return (
		<Button
			className="h-14 touch-manipulation rounded-xl text-2xl tabular-nums"
			type="button"
			variant="outline"
			{...props}
		/>
	);
}

export interface KeypadProps {
	onClear: () => void;
	onDigit: (digit: number) => void;
	onErase: () => void;
	onRandom: () => void;
	/** False once every code was tried. */
	randomLeft: boolean;
}

/**
 * The keys of the code control. Touch screens and narrow windows get a large
 * keypad on the page, so no system keyboard covers the safe; with a mouse and
 * a keyboard only the random code and clear buttons are left.
 */
export function SafeKeypad({
	onClear,
	onDigit,
	onErase,
	onRandom,
	randomLeft,
}: KeypadProps) {
	return (
		<>
			<fieldset
				aria-label="Keypad"
				className="grid min-w-0 grid-cols-3 gap-2 md:pointer-fine:hidden"
			>
				{KEYS.map((digit) => (
					<Key key={digit} onClick={() => onDigit(digit)}>
						{digit}
					</Key>
				))}
				<Key aria-label="Random code" disabled={!randomLeft} onClick={onRandom}>
					<span className="flex flex-col items-center gap-0.5 text-xs">
						<DicesIcon className="size-5" />
						Random
					</span>
				</Key>
				<Key onClick={() => onDigit(0)}>0</Key>
				<Key aria-label="Delete the last digit" onClick={onErase}>
					<DeleteIcon className="size-6" />
				</Key>
			</fieldset>
			<div className="hidden grid-cols-2 gap-2 md:pointer-fine:grid">
				<Button
					className="h-10"
					disabled={!randomLeft}
					onClick={onRandom}
					type="button"
					variant="outline"
				>
					<DicesIcon />
					Random code
				</Button>
				<Button
					className="h-10"
					onClick={onClear}
					type="button"
					variant="outline"
				>
					Clear
				</Button>
			</div>
		</>
	);
}
