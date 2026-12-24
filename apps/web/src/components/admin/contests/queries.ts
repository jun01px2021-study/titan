// Where the staff page of the art contests (#404) reads and writes. The list
// and the entries are the public ones; only the changes are staff routes.
import { CONTESTS_PATH } from "@hype/contracts/art-contests";

export const STAFF_CONTESTS_PATH = `${CONTESTS_PATH}/admin`;
export const STAFF_CONTESTS_KEY = ["admin", "contests"] as const;
