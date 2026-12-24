import { ScopeChip } from "./board-scope-bar";
import { MISSION_RUNS_PATH } from "./mission-runs";
import { MISSION_TIMES_PATH } from "./mission-times";

/** The two ways into the MvM records: by mission, or by finished run. */
export function MissionPages({ shown }: { shown: "missions" | "runs" }) {
	return (
		<nav aria-label="MvM records" className="mb-6 flex gap-1.5">
			<ScopeChip active={shown === "missions"} href={MISSION_TIMES_PATH}>
				Missions
			</ScopeChip>
			<ScopeChip active={shown === "runs"} href={MISSION_RUNS_PATH}>
				Find a run
			</ScopeChip>
		</nav>
	);
}
