import { DomainError } from "@hype/contracts/errors";

/** Domain error of Mileage (#326); the global `onError` renders it. */
export class MileageError extends DomainError {
	declare readonly status: 400 | 404 | 409;
	constructor(status: MileageError["status"], code: string, message: string) {
		super(status, code, message);
		this.name = "MileageError";
	}
}

export const rewardNotFound = () =>
	new MileageError(
		404,
		"MILEAGE_REWARD_NOT_FOUND",
		"Mileage cannot claim that look"
	);

export const rewardOwned = () =>
	new MileageError(409, "MILEAGE_REWARD_OWNED", "You have this look already");

export const notEnoughMileage = () =>
	new MileageError(
		400,
		"NOT_ENOUGH_MILEAGE",
		"You do not have enough Mileage for this yet"
	);
