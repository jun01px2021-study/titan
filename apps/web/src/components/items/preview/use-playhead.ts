"use client";

import { useEffect, useState } from "react";

import { playerTime } from "@/lib/audio/item-sound-player";

/** Seconds into the sound that plays now, redrawn every frame. */
export function usePlayhead(playing: boolean, duration: number): number {
	const [seconds, setSeconds] = useState(0);
	useEffect(() => {
		if (!(playing && duration > 0)) {
			setSeconds(0);
			return;
		}
		let frame = 0;
		const tick = () => {
			setSeconds(Math.min(duration, playerTime()));
			frame = requestAnimationFrame(tick);
		};
		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	}, [playing, duration]);
	return seconds;
}
