import { RELEASES_URL } from "@hype/contracts/release-notes";
import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";

import { useShownZone } from "@/hooks/use-viewer-zone";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api-client";
import { formatWithUtc } from "@/lib/utc";

const SHA_RE = /^[0-9a-f]{40}$/;
const SOURCE_RE = /^[\w.-]+\/[\w.-]+$/;
const LINK =
	"rounded-sm outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The build this site runs, stamped by the image build (apps/web/Dockerfile,
 * scripts/build-info). Next inlines `process.env.NEXT_PUBLIC_*`, so the values
 * are fixed in the bundle; dev and CI have none and show nothing.
 */
const BUILD = {
	commit: process.env.NEXT_PUBLIC_BUILD_COMMIT ?? "",
	number: process.env.NEXT_PUBLIC_BUILD_NUMBER ?? "",
	source: process.env.NEXT_PUBLIC_BUILD_SOURCE ?? "",
	time: process.env.NEXT_PUBLIC_BUILD_TIME ?? "",
};

/**
 * The latest titan release on GitHub, linked to its page: the build the game
 * servers run too (titantf/titan#1072). Read when the menu opens, so a new
 * release shows without a site deploy; no answer leaves the line without it.
 */
function ReleaseVersion() {
	const t = useT();
	const { data } = useQuery({
		queryFn: () =>
			api.get<{ buildName: string; version: string }>("/api/servers/version"),
		queryKey: ["servers", "version"],
		staleTime: 5 * 60_000,
	});
	if (!data?.buildName) {
		return null;
	}
	return (
		<>
			<a
				className={LINK}
				href={`${RELEASES_URL}/tag/${encodeURIComponent(data.buildName)}`}
				rel="noopener"
				target="_blank"
			>
				{t("Version {version}", { version: data.version })}
			</a>
			{" · "}
		</>
	);
}

/**
 * "Version 3.2.0.410 · Build 357e37d · Built 13 Dec 2026, 09:40 (01:40 UTC)":
 * the short commit (as GET /api/version and /version.json give it) links to the
 * commit on GitHub, the time is the viewer's with UTC beside it (#1713; UTC alone
 * on the server and while hydrating). Shown at the foot of the account menu
 * (menu-fine-print.tsx).
 */
export function BuildStamp({ className }: { className?: string }) {
	const t = useT();
	const zone = useShownZone();
	if (!SHA_RE.test(BUILD.commit)) {
		return null;
	}
	const short = BUILD.commit.slice(0, 7);
	const count = BUILD.number ? ` (build ${BUILD.number})` : "";
	const built = formatWithUtc(BUILD.time, zone);
	const commit = SOURCE_RE.test(BUILD.source) ? (
		<a
			className={LINK}
			href={`https://github.com/${BUILD.source}/commit/${BUILD.commit}`}
			rel="noopener"
			target="_blank"
			title={`Commit ${BUILD.commit}${count}`}
		>
			{t("Build {short}", { short })}
		</a>
	) : (
		<span title={`Commit ${BUILD.commit}${count}`}>
			{t("Build {short}", { short })}
		</span>
	);
	return (
		<span
			className={cn("font-mono tabular-nums", className)}
			data-build-stamp=""
		>
			<ReleaseVersion />
			{commit}
			{built ? (
				<>
					{` · ${t("Built")} `}
					<time dateTime={BUILD.time}>{built}</time>
				</>
			) : null}
		</span>
	);
}
