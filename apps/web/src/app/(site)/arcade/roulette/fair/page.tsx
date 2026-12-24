import type { RouletteVerification } from "@hype/contracts/roulette";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { CheckIcon, XIcon } from "lucide-react";
import type { Metadata } from "next";

import { FairRow, ProvablyFairCard } from "@/components/casino/provably-fair";
import { Pocket, roundName } from "@/components/casino/roulette/pocket";
import { VerifyForm } from "@/components/casino/verify-form";
import { ViewerDate } from "@/components/core/viewer-date";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Check a roulette round after its spin: paste its hash to see the server seed, the public seed and the winning number, then rebuild the SHA-256 hash yourself.",
	path: "/arcade/roulette/fair",
	title: "Roulette fairness",
});

const HASH_RE = /^[a-f0-9]{64}$/i;

function Result({ result }: { result: RouletteVerification | null }) {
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
				<FairRow
					label="Winning number"
					value={<Pocket pocket={result.pocket} />}
				/>
				<FairRow label="Server seed" value={result.serverSeed} />
				<FairRow label="Public seed" value={result.publicSeed} />
				<FairRow label="Hash before the spin" value={result.hash} />
				<FairRow label="Recomputed hash" value={result.computedHash} />
			</dl>
		</div>
	);
}

export default async function RouletteFairPage({
	searchParams,
}: {
	searchParams: Promise<{ hash?: string }>;
}) {
	const { hash } = await searchParams;
	const valid = typeof hash === "string" && HASH_RE.test(hash);
	const result = valid
		? await apiGetOrNull<RouletteVerification>("/api/casino/roulette/verify", {
				hash,
			})
		: null;
	return (
		<div className="space-y-4">
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Roulette", path: "/arcade/roulette" },
					{ name: "Provably fair", path: "/arcade/roulette/fair" },
				])}
			/>
			<Card>
				<CardHeader>
					<CardTitle>Verify hash</CardTitle>
					<CardDescription>
						Paste the hash of a round after its spin to see and check its seeds.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<VerifyForm
						action="/arcade/roulette/fair"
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
				snippet={`const round = 123;
const serverSeed = "9f5a2ca4ca5fc30d1735b09914f90eea";
const publicSeed = "8509873841";
const pocket = 17;
// Node.js
const hash = require("crypto")
  .createHash("sha256")
  .update(\`\${serverSeed}-\${publicSeed}-\${round}-\${pocket}\`)
  .digest("hex");
console.log(\`Round \${round} landed on \${pocket} with the hash \${hash}\`);`}
				variables={[
					[
						"serverSeed",
						"16 random bytes from a secure generator (hex), shown after the spin",
					],
					["publicSeed", "Ten random digits, shown while the round is open"],
					["round", "The number of the round"],
					["pocket", "The winning number, 0 to 36"],
					[
						"hash",
						"sha256 of everything above joined with '-', shown before the first bet",
					],
				]}
			>
				The winning number is drawn when a round opens, and its hash is shown
				before anybody bets, so it cannot be changed afterwards. Check any past
				round with the snippet below.
			</ProvablyFairCard>
		</div>
	);
}
