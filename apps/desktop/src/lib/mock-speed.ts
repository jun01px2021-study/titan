// Browser mock of `test_upload_speed` (src-tauri/src/upload_test.rs).
const MB = 1024 * 1024;

export async function mockUploadTest(tf2Running: boolean | null) {
	if (tf2Running) {
		throw Object.assign(new Error("TF2 is running. Close it and try again."), {
			code: "GAME_RUNNING",
		});
	}
	await new Promise((done) => setTimeout(done, 1000));
	return Math.round(3.4 * MB);
}
