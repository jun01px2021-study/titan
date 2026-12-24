"use client";

/**
 * The game's one button, held or tapped. A finger, the mouse, Space or Enter
 * press and let go; the keys work anywhere on the page where nothing else has
 * the focus. A click that comes without any of them (a screen reader, a
 * switch) can not be held, so it counts as one press.
 */
import { type MouseEvent, type PointerEvent, useEffect, useRef } from "react";

const isPressKey = ({ key }: KeyboardEvent) => key === " " || key === "Enter";

export function usePress(
	onPress: (held: boolean) => void,
	onRelease: () => void
) {
	const element = useRef<HTMLButtonElement>(null);
	const latest = useRef({ onPress, onRelease });
	useEffect(() => {
		latest.current = { onPress, onRelease };
	});

	useEffect(() => {
		const ours = (event: KeyboardEvent) =>
			isPressKey(event) &&
			!(event.ctrlKey || event.metaKey || event.altKey) &&
			(event.target === document.body || event.target === element.current);
		const onDown = (event: KeyboardEvent) => {
			if (!ours(event)) {
				return;
			}
			event.preventDefault();
			if (!event.repeat) {
				latest.current.onPress(true);
			}
		};
		const onUp = (event: KeyboardEvent) => {
			if (ours(event)) {
				// Without this the browser clicks the button once more.
				event.preventDefault();
			}
			if (isPressKey(event)) {
				latest.current.onRelease();
			}
		};
		const onAway = () => latest.current.onRelease();
		window.addEventListener("keydown", onDown);
		window.addEventListener("keyup", onUp);
		window.addEventListener("blur", onAway);
		return () => {
			window.removeEventListener("keydown", onDown);
			window.removeEventListener("keyup", onUp);
			window.removeEventListener("blur", onAway);
		};
	}, []);

	return {
		onClick: (event: MouseEvent) => {
			if (event.detail === 0) {
				latest.current.onPress(false);
			}
		},
		onContextMenu: (event: MouseEvent) => event.preventDefault(),
		onLostPointerCapture: () => latest.current.onRelease(),
		onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
			if (event.button !== 0 || !event.isPrimary) {
				return;
			}
			event.currentTarget.setPointerCapture(event.pointerId);
			latest.current.onPress(true);
		},
		ref: element,
	};
}
