import type { CrashVerification } from "@hype/contracts/crash";
import { crashText } from "@hype/contracts/crash-rules";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { CheckIcon, XIcon } from "lucide-react";
import type { Metadata } from "next";

import { roundName } from "@/components/casino/crash/crash-mark";
import { FairRow, ProvablyFairCard } from "@/components/casino/provably-fair";
import { VerifyForm } from "@/components/casino/verify-form";
import { ViewerDate } from "@/components/core/viewer-date";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Check a crash round after it ended: paste its hash to see the server seed, the public seed and the crash point, then work out both the crash point and the SHA-256 hash yourself.",
	path: "/arcade/crash/fair",
	title: "Crash fairness",
});

const HASH_RE = /^[a-f0-9]{64}$/i;

function Result({ result }: { result: CrashVerification | null }) {
	if (!result) {
		return (
			<p className="text-muted-foreground text-sm">
				The round has either not yet ended or does not exist.
			</p>
		);
	}
	return (
		<div className="space-y-2">
			<p
				className={`flex items-center gap-2 font-medium ${result.matches ? "text-success" : "text-destructive"}`}
			>
				{result.matches ? (
					<CheckIcon className="size-4" />
				) : (
					<XIcon className="size-4" />
				)}
				{result.matches ? "Verified" : "Hash mismatch"}
			</p>
			<dl className="divide-y">
				<FairRow label="Round" value={roundName(result.table, result.number)} />
				<FairRow
					label="Date"
					value={<ViewerDate at={result.settledAt} format="time" />}
				/>
				<FairRow label="Crashed at" value={crashText(result.crash)} />
				<FairRow
					label="Crash point from the seeds"
					value={crashText(result.computedCrash)}
				/>
				<FairRow label="Server seed" value={result.serverSeed} />
				<FairRow label="Public seed" value={result.publicSeed} />
				<FairRow label="Hash before the round" value={result.hash} />
				<FairRow label="Recomputed hash" value={result.computedHash} />
			</dl>
		</div>
	);
}

export default async function CrashFairPage({
	searchParams,
}: {
	searchParams: Promise<{ hash?: string }>;
}) {
	const { hash } = await searchParams;
	const valid = typeof hash === "string" && HASH_RE.test(hash);
	const result = valid
		? await apiGetOrNull<CrashVerification>("/api/casino/crash/verify", {
				hash,
			})
		: null;
	return (
		<div className="space-y-4">
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Crash", path: "/arcade/crash" },
					{ name: "Provably fair", path: "/arcade/crash/fair" },
				])}
			/>
			<Card>
				<CardHeader>
					<CardTitle>Verify hash</CardTitle>
					<CardDescription>
						Paste the hash of a round after its crash to see and check its
						seeds.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<VerifyForm
						action="/arcade/crash/fair"
						defaultValue={valid ? hash : ""}
					/>
					{valid ? <Result result={result} /> : null}
					{hash && !valid ? (
						<p className="text-destructive text-sm">
							That is not a valid hash.
						</p>
					) : null}
				</CardContent>
			</Card>
			<ProvablyFairCard
				snippet={`const round = 118;
const serverSeed = "9f5a2ca4ca5fc30d1735b09914f90eea";
const publicSeed = "8509873841";
// Node.js
const { createHash, createHmac } = require("crypto");
const hmac = createHmac("sha256", serverSeed)
  .update(\`\${publicSeed}:\${round}\`)
  .digest("hex");
const u = Number.parseInt(hmac.slice(0, 13), 16) / 2 ** 52;
const point = Math.floor(3600 / (37 * (1 - u)));
const crash = Math.min(10000, Math.max(100, point));
const hash = createHash("sha256")
  .update(\`\${serverSeed}-\${publicSeed}-\${round}-\${crash}\`)
  .digest("hex");
console.log(\`Round \${round} crashed at \${crash / 100}x with the hash \${hash}\`);`}
				variables={[
					[
						"serverSeed",
						"16 random bytes from a secure generator (hex), shown after the crash",
					],
					["publicSeed", "Ten random digits, shown while the round is open"],
					["round", "The number of the round"],
					[
						"crash",
						"The crash point in hundredths, worked out of the seeds: 231 is 2.31x",
					],
					[
						"hash",
						"sha256 of everything above joined with '-', shown before the first bet",
					],
				]}
			>
				The crash point is worked out of the seeds when a round opens, and its
				hash is shown before anybody bets, so it cannot be changed afterwards. A
				round reaches a multiplier with a chance of 36/37 divided by that
				multiplier. The 1/37 that is missing, about 2.7%, is what the table
				keeps.
			</ProvablyFairCard>
		</div>
	);
}
