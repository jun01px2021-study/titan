"use client";

import type { ServerReloadSent } from "@hype/contracts/staff-server-reload";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { RotateCwIcon } from "lucide-react";

import { StatusPill } from "@/components/admin/kit/status-pill";
import { errorMessage } from "@/lib/api-client";

import { ServerPlaceName } from "../server-place-name";
import {
	allAnswered,
	type ReloadLine,
	reloadIds,
	serverResult,
} from "./reload-model";
import { reloadStatusQuery } from "./reload-queries";

function AnswerLine({ line }: { line: ReloadLine }) {
	return (
		<li>
			<p className="wrap-anywhere font-mono text-muted-foreground text-xs">
				{line.command}
			</p>
			{line.answer ? (
				<pre className="wrap-anywhere mt-1 whitespace-pre-wrap rounded-md bg-tint px-2 py-1.5 font-mono text-xs">
					{line.answer.trim()}
				</pre>
			) : null}
			{line.answer === "" ? (
				<p className="text-xs">Done. The server printed nothing.</p>
			) : null}
		</li>
	);
}

/** What each server answered to a reload; fills in while they answer. */
export function ReloadResults({
	sent,
	sentAt,
}: {
	sent: ServerReloadSent;
	sentAt: number;
}) {
	const ids = reloadIds(sent);
	const { data, error, refetch } = useQuery(reloadStatusQuery(ids, sentAt));
	const items = data?.items ?? [];
	const open = ids.length > 0 && !allAnswered(data?.items);
	return (
		<div className="space-y-3">
			<div aria-live="polite" role="status">
				<ul className="space-y-4">
					{sent.servers.map((server) => {
						const { lines, pill } = serverResult(
							server.commandIds,
							sent.commands,
							items
						);
						return (
							<li className="space-y-2" key={server.id}>
								<div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
									<ServerPlaceName
										className="min-w-0 flex-1 basis-52 text-sm"
										place={server}
									/>
									<StatusPill dot tone={pill.tone}>
										{pill.label}
									</StatusPill>
								</div>
								{lines.length > 0 ? (
									<ul className="space-y-2">
										{lines.map((line) => (
											<AnswerLine key={line.id} line={line} />
										))}
									</ul>
								) : null}
							</li>
						);
					})}
				</ul>
			</div>
			{error ? (
				<p className="text-destructive text-sm" role="alert">
					{errorMessage(error, "Could not read the answers")}
				</p>
			) : null}
			{open ? (
				<Button onClick={() => refetch()} size="sm" variant="outline">
					<RotateCwIcon data-icon="inline-start" />
					Check again
				</Button>
			) : null}
		</div>
	);
}
