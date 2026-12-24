/** A device with this much memory or less (GB) keeps the still. */
const SMALL_MEMORY = 2;

/**
 * A weak phone, or a visitor who asked to save data: no 3D player there. In a
 * file of its own, so a place can ask before it loads any 3D code.
 */
export function keepsStill(): boolean {
	const { connection, deviceMemory } = navigator as Navigator & {
		connection?: { saveData?: boolean };
		deviceMemory?: number;
	};
	return (
		connection?.saveData === true ||
		(deviceMemory !== undefined && deviceMemory <= SMALL_MEMORY)
	);
}
