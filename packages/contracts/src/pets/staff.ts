// The species only staff could pick with !pets (#1444): the ones with an admin
// flag other than Titan+'s in pets.cfg. scripts/game/pets-staff.test.ts keeps
// this list equal to that file.
export const STAFF_PET_SPECIES: ReadonlySet<number> = new Set([136, 137]);

export const isStaffPet = (species: number): boolean =>
	STAFF_PET_SPECIES.has(species);
