import { VALUE_STAKES_OPEN } from "@hype/contracts/casino-stakes";

let open = VALUE_STAKES_OPEN;

/** Whether games of chance take items and credits as a stake (#1770). */
export const valueStakesOpen = (): boolean => open;

/**
 * Test-only: the preload (src/test-setup.ts) opens the stakes so the suites
 * of these games keep testing how a stake is held, paid and returned; the
 * closed-stakes suites close them again. Production never calls this.
 */
export function setValueStakesForTests(on: boolean): void {
	open = on;
}
