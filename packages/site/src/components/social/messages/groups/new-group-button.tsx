"use client";

import { Button } from "@hype/ui/components/button";
import { PlusIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

import { preloadChunk } from "@/components/core/lazy-dialog";

const loadDialog = () => import("./new-group-dialog");
const NewGroupDialog = dynamic(
	() => loadDialog().then((m) => m.NewGroupDialog),
	{ ssr: false }
);
const preload = preloadChunk(loadDialog);

/** Starts a group chat, from the head of the message list. */
export function NewGroupButton() {
	const [open, setOpen] = useState(false);
	return (
		<>
			<Button
				aria-haspopup="dialog"
				className="rounded-full"
				onClick={() => setOpen(true)}
				onFocus={preload}
				onPointerEnter={preload}
				size="sm"
				variant="secondary"
			>
				<PlusIcon />
				New group
			</Button>
			{open ? <NewGroupDialog onClose={() => setOpen(false)} /> : null}
		</>
	);
}
