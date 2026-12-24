// The programs a map add runs (titantf/titan#1489): bzip2 and xz, which are in
// the API image (apps/server/Dockerfile).
import { which } from "bun";

/** Says in words for staff that the program is not there. */
export function assertTool(tool: string): void {
	if (!which(tool)) {
		throw new Error(`${tool} is not installed on the API server.`);
	}
}
