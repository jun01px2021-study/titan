"use client";

import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cn } from "cn";
import { Loader2Icon } from "lucide-react";
import { useEffect, useId, useState } from "react";

/**
 * The last button with a `busy` state that was pressed. Several buttons often
 * share one save (a row of actions, a confirmation and its trigger): all of
 * them lock, and only the pressed one turns.
 */
let lastPressed: string | null = null;

/**
 * Behind `<Button busy>`: while `busy`, the button is locked and the pressed
 * one shows a turning circle in place of its icon, so a press never looks as
 * if nothing happened (#1533).
 */
export function BusyButton({
	busy,
	children,
	className,
	disabled = false,
	onClick,
	...props
}: Omit<ButtonPrimitive.Props, "className"> & {
	busy: boolean;
	className?: string;
}) {
	const id = useId();
	const [pressed, setPressed] = useState(false);
	useEffect(() => {
		setPressed(busy && lastPressed === id);
	}, [busy, id]);
	const turning = busy && pressed;
	const press = () => {
		lastPressed = id;
	};
	return (
		<ButtonPrimitive
			aria-busy={busy}
			className={cn(
				className,
				turning && "[&_svg:not([data-slot=busy])]:hidden"
			)}
			disabled={disabled || busy}
			onClick={(event) => {
				press();
				onClick?.(event);
			}}
			// A button that is held locks before its click comes.
			onKeyDownCapture={press}
			onPointerDownCapture={press}
			{...props}
		>
			{turning ? (
				<Loader2Icon aria-hidden className="animate-spin" data-slot="busy" />
			) : null}
			{children}
		</ButtonPrimitive>
	);
}
