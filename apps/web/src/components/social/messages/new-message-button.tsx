"use client";

import { Button } from "@hype/ui/components/button";
import dynamic from "next/dynamic";
import { type ComponentProps, useState } from "react";

import { preloadChunk } from "@/components/core/lazy-dialog";

const loadDialog = () => import("./new-message-dialog");
const NewMessageDialog = dynamic(
	() => loadDialog().then((m) => m.NewMessageDialog),
	{ ssr: false }
);
const preload = preloadChunk(loadDialog);

/** Picks a player to write to, right here (#2030). Looks as it is told to. */
export function NewMessageButton(
	button: Omit<
		ComponentProps<typeof Button>,
		"onClick" | "onFocus" | "onPointerEnter"
	>
) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<Button
				aria-haspopup="dialog"
				{...button}
				onClick={() => setOpen(true)}
				onFocus={preload}
				onPointerEnter={preload}
			/>
			{open ? <NewMessageDialog onClose={() => setOpen(false)} /> : null}
		</>
	);
}
