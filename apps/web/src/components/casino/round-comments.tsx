"use client";

import type { CommentPageType } from "@hype/contracts/comment-pages";
import { Button } from "@hype/ui/components/button";
import { ChevronDownIcon, MessageCircleIcon } from "lucide-react";
import { useState } from "react";
import { PageThread } from "@/components/social/page-thread";

/** A past round's "Comments" button in its history: they open under it (#1636). */
export function RoundComments({
	number,
	type,
}: {
	number: number;
	type: CommentPageType;
}) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<Button
				aria-expanded={open}
				className="self-start"
				onClick={() => setOpen(!open)}
				size="sm"
				type="button"
				variant="ghost"
			>
				<MessageCircleIcon />
				Comments
				<ChevronDownIcon
					className={open ? "rotate-180 transition-transform" : ""}
				/>
			</Button>
			{open ? <PageThread id={number} layout="inline" type={type} /> : null}
		</>
	);
}
