"use client";

// "Add to book" from the item popover (#1619): the popover closes when the
// pointer leaves it, so its question is kept here and drawn once per page by
// the popover's host. The item window draws its own.
import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";

const AddToBookDialog = dynamic(
	() => import("./add-to-book-dialog").then((m) => m.AddToBookDialog),
	{ ssr: false }
);

/** The copy that would go in the book. */
export interface BookCopy {
	id: string;
	/** Its name as text, with its rarity. */
	name: string;
	/** XP for it, before any XP boost; 0 when it paid before. */
	xp: number;
}

const listeners = new Set<() => void>();
let asked: BookCopy | null = null;

/** Asks whether the copy goes in the book; null takes the question away. */
export function askAddToBook(copy: BookCopy | null) {
	asked = copy;
	for (const listener of listeners) {
		listener();
	}
}

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

const read = () => asked;
const readServer = () => null;
const close = () => askAddToBook(null);

export function AddToBookHost() {
	const copy = useSyncExternalStore(subscribe, read, readServer);
	return copy ? <AddToBookDialog copy={copy} onClose={close} /> : null;
}
