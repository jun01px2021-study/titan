import { Alert, AlertDescription, AlertTitle } from "@hype/ui/components/alert";
import { Button } from "@hype/ui/components/button";
import { cn } from "cn";
import { CircleAlertIcon, RefreshCwIcon } from "lucide-react";
import type { ReactNode } from "react";

import { type Retryable, useRetry } from "../lib/connection";
import { errorDetail, errorMessage } from "../lib/tauri";

/** Retry for a list or page that didn't load. */
export function RetryButton({
	className,
	query,
	size = "sm",
	variant = "outline",
}: {
	className?: string;
	query: Retryable;
	size?: "default" | "sm";
	variant?: "default" | "outline" | "secondary";
}) {
	const { busy, retry } = useRetry(query);
	return (
		<Button
			className={cn("rounded-full", className)}
			disabled={busy}
			onClick={retry}
			size={size}
			variant={variant}
		>
			<RefreshCwIcon
				className={cn(busy && "animate-spin motion-reduce:animate-none")}
				data-icon="inline-start"
			/>
			Retry
		</Button>
	);
}

/** The technical text of an error, for a bug report; closed until asked for. */
export function ErrorDetails({ error }: { error: unknown }) {
	const detail = errorDetail(error);
	if (!detail) {
		return null;
	}
	return (
		<details className="mt-2 text-xs">
			<summary className="w-fit cursor-pointer">Show details</summary>
			<p className="selectable mt-1 break-words font-mono">{detail}</p>
		</details>
	);
}

/** What went wrong in plain words, Retry, and the details when asked for. */
export function LoadError({
	children,
	error,
	icon = <CircleAlertIcon />,
	query,
	title,
}: {
	/** Said instead of the error's own message. */
	children?: ReactNode;
	error: unknown;
	icon?: ReactNode;
	query: Retryable;
	title: string;
}) {
	return (
		<Alert role="alert">
			{icon}
			<AlertTitle>{title}</AlertTitle>
			<AlertDescription>
				<span className="block">{children ?? errorMessage(error)}</span>
				<RetryButton className="mt-3" query={query} />
				<ErrorDetails error={error} />
			</AlertDescription>
		</Alert>
	);
}
