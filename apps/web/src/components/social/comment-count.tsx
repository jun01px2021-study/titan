import { MessageSquareIcon } from "lucide-react";
import { Num } from "@/components/core/num";

/** How many comments a row's page has, on lists (#1636); nothing without any. */
export function CommentCount({ value }: { value: number }) {
	return value > 0 ? (
		<span
			className="inline-flex shrink-0 items-center gap-1 font-mono text-muted-foreground text-xs tabular-nums"
			title={value === 1 ? "1 comment" : `${value} comments`}
		>
			<MessageSquareIcon aria-hidden className="size-3.5" />
			<Num value={value} />
			<span className="sr-only">{value === 1 ? "comment" : "comments"}</span>
		</span>
	) : null;
}
