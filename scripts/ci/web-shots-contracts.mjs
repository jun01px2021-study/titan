// Test data of an empty Contract market (#1667) for the Web shots workflow,
// the set "contracts-empty" of web-shots-fixtures.mjs: the live contracts for
// a made-up player, with nothing on offer on the Market and three contracts
// already claimed. The page is made on the server, so "refetch" comes first.

const CLAIMED = 3;
const HOUR_MS = 3_600_000;

const ago = (hours) => new Date(Date.now() - hours * HOUR_MS).toISOString();

/** The set for a made-up player. */
export const contractsEmpty = (viewer) => () => ({
	reads: {
		"/api/core/viewer": () => viewer,
		"/api/progression/hub": (live) => {
			const jobs = live.contracts.filter(({ kind }) => kind === "job");
			const claimed = jobs.slice(0, CLAIMED).map((contract, i) => ({
				...contract,
				claimedAt: ago(5 + 20 * i),
				completedAt: ago(6 + 20 * i),
				dropFeeCents: null,
				offerEndsAt: null,
				startedAt: ago(12 + 20 * i),
				status: "claimed",
				tasks: contract.tasks.map((task) => ({ ...task, progress: task.goal })),
			}));
			return {
				...live,
				contracts: [
					...live.contracts.filter(({ kind }) => kind !== "job"),
					...claimed,
				],
				viewer: {
					credits: viewer.balances.credits,
					name: viewer.user.name,
					userId: viewer.user.id,
				},
			};
		},
	},
	writes: [],
});
