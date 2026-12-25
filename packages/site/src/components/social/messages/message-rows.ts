"use client";
// The first rows of a message's right-click menu, in every conversation.
import { useRouter } from "next/navigation";

import type { OwnMenuRow } from "@/components/site/own-menu";
import type { AuthorSummary } from "@/components/social/types";
import { toast } from "@/lib/toast";

interface Message {
	mine: boolean;
	text: string;
}

async function copyText(text: string) {
	try {
		await navigator.clipboard.writeText(text);
		toast.success("Message copied");
	} catch {
		toast.error("Could not copy the message.");
	}
}

export function useMessageRows() {
	const router = useRouter();
	return (
		{ mine, text }: Message,
		sender: AuthorSummary | null | undefined
	): OwnMenuRow[] => {
		const copy: OwnMenuRow = {
			id: "copy",
			label: "Copy text",
			run: () => copyText(text),
		};
		return mine || !sender
			? [copy]
			: [
					copy,
					{
						id: "profile",
						label: "View profile",
						run: () => router.push(`/u/${sender.steamId}`),
					},
				];
	};
}
