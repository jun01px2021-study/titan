import { DialogHeader, DialogTitle } from "@hype/ui/components/dialog";
import { Skeleton } from "@hype/ui/components/skeleton";

import { QueryError } from "@/components/site/query-state";
import { useT } from "@/i18n/provider";

/** The item window while its item loads: as tall as the item will be (#2128). */
function InspectLoading() {
	const t = useT();
	return (
		<>
			<DialogHeader>
				<DialogTitle className="sr-only">{t("Loading item")}</DialogTitle>
				<Skeleton className="h-5 w-3/5" />
				<div className="flex gap-1.5">
					<Skeleton className="h-5 w-16 rounded-full" />
					<Skeleton className="h-5 w-20 rounded-full" />
				</div>
			</DialogHeader>
			<Skeleton className="mx-auto size-40" />
			<Skeleton className="h-4 w-1/2" />
			<Skeleton className="h-28 w-full" />
			<div className="flex flex-wrap gap-2">
				<Skeleton className="h-8 w-32" />
				<Skeleton className="h-8 w-28" />
				<Skeleton className="h-8 w-24" />
			</div>
		</>
	);
}

/** The window without its item: it loads, or could not. */
export function InspectPending({
	error,
	onRetry,
}: {
	error: unknown;
	onRetry: () => void;
}) {
	const t = useT();
	const title = t("Couldn't load this item");
	return error ? (
		<>
			<DialogTitle className="sr-only">{title}</DialogTitle>
			<QueryError
				className="bg-muted"
				error={error}
				onRetry={onRetry}
				title={title}
			/>
		</>
	) : (
		<InspectLoading />
	);
}
