"use client";

// Step 4: titan.tf's server builds the HUD from the layout and your fonts,
// and the page reads the zip with its progress and saves it. Fonts the layout
// uses but this browser no longer has are named first, since the build needs
// their files.

import { ApiError } from "@hype/contracts/http-client";
import type { HudLayout } from "@hype/tf-hud";
import { Button } from "@hype/ui/components/button";
import { DownloadIcon } from "lucide-react";

import { DownloadStatus, useDownload } from "@/components/core/file-download";
import { type DownloadFile, downloads, isRunning } from "@/lib/file-downloads";
import { compileLayout, HUD_COMPILE_PATH } from "@/lib/tf2/hud/api";
import { installNotes } from "@/lib/tf2/hud/install-notes";
import { fontName } from "@/lib/tf2/hud/look";

import { SfmStep } from "../sfm/sfm-step";
import { stepNumber } from "./steps";
import type { FontFiles } from "./use-font-files";

const SECOND_MS = 1000;

/** What the page says when the server would not build the HUD. */
export function compileError(error: unknown): string {
	if (!(error instanceof ApiError)) {
		return "The HUD could not be built. Check your connection and try again.";
	}
	if (error.status === 429) {
		const wait = Math.ceil((error.retryAfterMs ?? 60 * SECOND_MS) / SECOND_MS);
		return `That is a lot of builds in a row. Try again in ${wait} s.`;
	}
	return error.message;
}

export function DownloadStep({
	fonts,
	layout,
}: {
	fonts: FontFiles;
	layout: HudLayout;
}) {
	const missing = fonts.missing(layout);
	const file: DownloadFile = {
		explain: compileError,
		href: HUD_COMPILE_PATH,
		label: "titan-hud.zip",
		open: (signal) => compileLayout(layout, fonts.uploads(layout), signal),
	};
	const running = isRunning(useDownload(file.href));
	return (
		<SfmStep n={stepNumber("Download")} title="Download">
			{missing.length > 0 ? (
				<p className="text-destructive text-sm" role="alert">
					Upload {missing.map(fontName).join(", ")} again under Look, or remove{" "}
					{missing.length === 1 ? "it" : "them"}, to build this HUD.
				</p>
			) : null}
			<Button
				className="w-full"
				disabled={missing.length > 0 || running}
				onClick={() => downloads.start(file)}
				size="lg"
			>
				<DownloadIcon />
				Download {layout.name}
			</Button>
			<DownloadStatus
				className="text-sm"
				file={file}
				waitingText="Building your HUD"
			/>
			<div className="space-y-1 text-muted-foreground text-sm">
				{installNotes(layout).map((note) => (
					<p key={note}>{note}</p>
				))}
			</div>
		</SfmStep>
	);
}
