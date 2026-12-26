"use client";

import { NEWS_TODO, type NewsTodoKind } from "@hype/contracts/whats-new";
import { Button, buttonVariants } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";

import { useT } from "@/i18n/provider";

import { useWidgetRoomy } from "../widget-roomy";
import type { QuickTodo } from "./quick-model";
import type { OnePress } from "./use-one-press";

export interface TodoActionProps {
	/** One action at a time for the whole list. */
	one: OnePress;
	todo: QuickTodo;
}

/** The size, word and spoken name of a row's button. */
export function useTodoButton({ kind }: QuickTodo, label: string) {
	const t = useT();
	const roomy = useWidgetRoomy();
	const word = t(label);
	return {
		"aria-label": `${word}: ${t(NEWS_TODO[kind].text)}`,
		children: word,
		className: cn("min-w-16 shrink-0", roomy && "h-11 px-4 text-sm"),
		size: "sm",
	} as const;
}

/** Does it here, on the home page. */
export function TodoButton({
	label,
	one: { busy, press },
	run,
	todo,
}: TodoActionProps & { label: string; run: () => Promise<unknown> }) {
	const look = useTodoButton(todo, label);
	return (
		<Button
			{...look}
			busy={busy === todo.kind}
			disabled={busy !== null && busy !== todo.kind}
			onClick={() => press(todo.kind, run)}
		/>
	);
}

/** What the button of a page says when "Open" says too little. */
const WORDS: Partial<Record<NewsTodoKind, string>> = {
	"guild-invite": "Answer",
	"guild-request": "Answer",
	"titan-plus": "Redeem",
	"trade-offer": "Answer",
};

/** Opens the page where it is done. */
export function TodoLink({ todo }: { todo: QuickTodo }) {
	const { className, size, ...look } = useTodoButton(
		todo,
		WORDS[todo.kind] ?? "Open"
	);
	return (
		<Link
			{...look}
			className={cn(buttonVariants({ size, variant: "outline" }), className)}
			href={NEWS_TODO[todo.kind].href as Route}
		/>
	);
}
