import { updateLabel } from "@hype/contracts/updates-limits";
import { Skeleton } from "@hype/ui/components/skeleton";

import { openSitePage } from "../lib/site-pages";
import { timeAgo } from "../lib/time";
import { useUpdates } from "../lib/use-updates";
import { HomeCard, OpenPage } from "./home-card";
import { RetryButton } from "./load-error";

const SHOWN = 4;

function Latest() {
	const updates = useUpdates();
	if (updates.data) {
		return updates.data.length > 0 ? (
			<ul className="-mx-2">
				{updates.data.slice(0, SHOWN).map((item) => {
					const label = updateLabel(item.type);
					return (
						<li key={item.id}>
							<button
								className="flex w-full min-w-0 items-baseline gap-3 rounded-xl px-2 py-2 text-left hover:bg-tint"
								onClick={() => openSitePage(item.href)}
								type="button"
							>
								<span className="min-w-0 flex-1 truncate text-[15px] leading-snug">
									{item.title}
								</span>
								<span className="shrink-0 text-muted-foreground text-xs">
									{label ? `${label} · ` : null}
									{timeAgo(item.date)}
								</span>
							</button>
						</li>
					);
				})}
			</ul>
		) : (
			<p className="text-muted-foreground text-sm">No updates yet.</p>
		);
	}
	if (updates.isError) {
		return (
			<>
				<p className="text-sm">The updates did not load.</p>
				<div>
					<RetryButton query={updates} size="default" variant="secondary" />
				</div>
			</>
		);
	}
	return <Skeleton className="h-28" />;
}

/** The latest updates of titan.tf; each opens its page. */
export function UpdatesCard() {
	return (
		<HomeCard
			action={
				<OpenPage
					label="All updates"
					onClick={() => openSitePage("/updates")}
				/>
			}
			title="Updates"
		>
			<Latest />
		</HomeCard>
	);
}
