import type { ReactNode } from "react";

/** Nothing picked yet (from `md`): one title, one line, one button. */
export function ChatPrompt({
	action,
	text,
	title,
}: {
	action: ReactNode;
	text: string;
	title: string;
}) {
	return (
		<div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
			<h2 className="max-w-md font-display font-extrabold text-[clamp(2rem,4vw,3rem)] uppercase leading-[0.95]">
				{title}
			</h2>
			<p className="max-w-sm text-muted-foreground">{text}</p>
			{action}
		</div>
	);
}
