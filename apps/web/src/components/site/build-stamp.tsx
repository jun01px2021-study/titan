import { RELEASES_URL } from "@hype/contracts/release-notes";
import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api-client";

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
 * "2026-12-13 01:40 UTC": the same text on the server and in every browser
 * (no time zone or locale), so the line never differs after hydration.
 */
function buildTime(iso: string): string | null {
	const time = Date.parse(iso);
	if (Number.isNaN(time)) {
		return null;
	}
	const text = new Date(time).toISOString();
	return `${text.slice(0, 10)} ${text.slice(11, 16)} UTC`;
}

/**
 * The latest titan release on GitHub, linked to its page: the build the game
 * servers run too (titantf/titan#1072). Read when the menu opens, so a new
 * release shows without a site deploy; no answer leaves the line without it.
 */
function ReleaseVersion() {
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
				Version {data.version}
			</a>
			{" · "}
		</>
	);
}

/**
 * "Version 3.2.0.410 · Build 357e37d · Built 2026-12-13 01:40 UTC": the short
 * commit (as GET /api/version and /version.json give it) links to the commit
 * on GitHub. Shown at the foot of the account menu (menu-fine-print.tsx).
 */
export function BuildStamp({ className }: { className?: string }) {
	if (!SHA_RE.test(BUILD.commit)) {
		return null;
	}
	const short = BUILD.commit.slice(0, 7);
	const count = BUILD.number ? ` (build ${BUILD.number})` : "";
	const built = buildTime(BUILD.time);
	const commit = SOURCE_RE.test(BUILD.source) ? (
		<a
			className={LINK}
			href={`https://github.com/${BUILD.source}/commit/${BUILD.commit}`}
			rel="noopener"
			target="_blank"
			title={`Commit ${BUILD.commit}${count}`}
		>
			Build {short}
		</a>
	) : (
		<span title={`Commit ${BUILD.commit}${count}`}>Build {short}</span>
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
					{" · Built "}
					<time dateTime={BUILD.time}>{built}</time>
				</>
			) : null}
		</span>
	);
}
