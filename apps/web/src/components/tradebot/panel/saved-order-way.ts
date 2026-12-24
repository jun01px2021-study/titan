// Who makes the Steam offer when you pay with keys or metal (#1849): the bot,
// or you with the order code. The last choice is kept in this browser.
"use client";

import type { BotOrderWay } from "@hype/contracts/bot-exchange";
import { useSyncExternalStore } from "react";

const KEY = "titan.bank.order-way";

const listeners = new Set<() => void>();
/** The choice of this visit, where the browser keeps nothing (private mode). */
let unsaved: BotOrderWay | null = null;

export function readOrderWay(): BotOrderWay {
	try {
		return (
			unsaved ?? (window.localStorage.getItem(KEY) === "self" ? "self" : "bot")
		);
	} catch {
		return "bot";
	}
}

export function writeOrderWay(way: BotOrderWay): void {
	try {
		if (way === "self") {
			window.localStorage.setItem(KEY, way);
		} else {
			window.localStorage.removeItem(KEY);
		}
		unsaved = null;
	} catch {
		unsaved = way;
	}
	for (const changed of listeners) {
		changed();
	}
}

function subscribe(changed: () => void) {
	listeners.add(changed);
	// Another tab picked the other way.
	window.addEventListener("storage", changed);
	return () => {
		listeners.delete(changed);
		window.removeEventListener("storage", changed);
	};
}

const botOnServer = (): BotOrderWay => "bot";

/** The bot in the server's HTML, then as this browser has it. */
export const useSavedOrderWay = (): BotOrderWay =>
	useSyncExternalStore(subscribe, readOrderWay, botOnServer);

/** The way an order starts now: without the bot's offers there is only the code. */
export const orderWay = (saved: BotOrderWay, botSends: boolean): BotOrderWay =>
	botSends ? saved : "self";
