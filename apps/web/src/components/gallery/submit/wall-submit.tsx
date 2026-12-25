"use client";

import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { ImageUpIcon } from "lucide-react";
import { Suspense } from "react";

import { useMe } from "@/hooks/use-me";

import { submissionsStatusQuery } from "./submissions";
import { type OpenPanels, SubmitPanels } from "./submit-panels";

function Buttons({
	canSubmit,
	openMine,
	openSubmit,
	videos,
}: OpenPanels & { videos: boolean }) {
	const { data: me } = useMe();
	if (!canSubmit) {
		return null;
	}
	return (
		<div className="flex flex-wrap gap-2 pt-2">
			<Button onClick={openSubmit} type="button">
				<ImageUpIcon aria-hidden />
				{videos ? "Send a screenshot or video" : "Send a screenshot"}
			</Button>
			{me ? (
				<Button onClick={openMine} type="button" variant="secondary">
					My submissions
				</Button>
			) : null}
		</div>
	);
}

/**
 * How players get a picture on the wall. While the server takes screenshots
 * (`GET /status`): the form and the player's own list. While it is closed,
 * or until it has answered, the old way: a link to our Discord. Only a
 * notification about an earlier screenshot still opens the list then.
 */
export function WallSubmit({ discordHref }: { discordHref: string }) {
	const { data: status } = useQuery(submissionsStatusQuery);
	const limits = status?.open ? status.limits : null;
	const videos = limits !== null && status?.videos === true;
	return (
		<>
			{limits ? null : (
				<p>
					Want yours on the wall?{" "}
					<a
						className="font-medium text-brand-text underline-offset-4 hover:underline"
						href={discordHref}
						rel="noopener"
						target="_blank"
					>
						Send it in on Discord.
					</a>
				</p>
			)}
			<Suspense fallback={null}>
				<SubmitPanels limits={limits} videos={videos}>
					{(panels) => <Buttons {...panels} videos={videos} />}
				</SubmitPanels>
			</Suspense>
		</>
	);
}
