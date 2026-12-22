// Drawing the QR code the server sends as modules. No QR encoder lives in
// the web app.
import type { AppSetup } from "@hype/contracts/two-step";

/** Rows of "0" (light) and "1" (dark), without the quiet zone. */
export type QrMatrix = AppSetup["qr"];

/** Light modules around the code that a scanner needs (QR standard: 4). */
export const QR_QUIET_ZONE = 4;

const ROW = /^[01]+$/;

/** The matrix is square and holds only "0" and "1". */
export function isQrMatrix(matrix: QrMatrix | null | undefined): boolean {
	if (!matrix || matrix.size < 21 || matrix.rows.length !== matrix.size) {
		return false;
	}
	return matrix.rows.every(
		(row) => row.length === matrix.size && ROW.test(row)
	);
}

/**
 * The dark modules as one SVG path, in module units from (0, 0): each run of
 * dark modules in a row is one rectangle, so the path stays short and the
 * modules have no hairline gaps between them.
 */
export function qrPath(matrix: QrMatrix): string {
	const parts: string[] = [];
	matrix.rows.forEach((row, y) => {
		let x = 0;
		while (x < row.length) {
			if (row[x] !== "1") {
				x += 1;
				continue;
			}
			let end = x;
			while (end < row.length && row[end] === "1") {
				end += 1;
			}
			parts.push(`M${x} ${y}h${end - x}v1h-${end - x}z`);
			x = end;
		}
	});
	return parts.join("");
}
