const STAFF_PATH = /^\/admin(?:[/?#]|$)/;

/**
 * Whether a path is a page of the staff console. The console keeps the site's
 * normal look under every site theme (`data-staff-console` on <html>,
 * titantf/titan#1784), so its warnings and states always read the same.
 */
export const isStaffPath = (path: string | null | undefined): boolean =>
	STAFF_PATH.test(path ?? "");
