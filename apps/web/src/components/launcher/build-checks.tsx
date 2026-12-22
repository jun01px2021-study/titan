"use client";

import { CopyButton } from "@/components/core/copy-button";
import {
	buildLabel,
	type LauncherBuild,
	shortSha256,
} from "@/lib/launcher/platforms";

import { LAUNCHER_COPY } from "./launcher-copy";

/**
 * What a visitor checks before running a file: its SHA-256, short on the
 * line, the full value in the title and the copy button. The portable zip
 * also says what it is.
 */
export function BuildChecks({ build }: { build: LauncherBuild }) {
	return (
		<div className="flex flex-col gap-0.5 text-muted-foreground text-xs">
			<p className="flex items-center gap-0.5 whitespace-nowrap">
				<span data-sha256={build.sha256} title={build.sha256}>
					{LAUNCHER_COPY.sha256} {shortSha256(build.sha256)}
				</span>
				<CopyButton
					label={`${LAUNCHER_COPY.copySha256} ${buildLabel(build)}`}
					size="icon-xs"
					value={build.sha256}
				/>
			</p>
			{build.kind === "portable" ? (
				<p className="max-w-72 leading-snug">{LAUNCHER_COPY.portable}</p>
			) : null}
		</div>
	);
}
