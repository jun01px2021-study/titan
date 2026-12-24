// Test data of the marks beside your own name (#1502) for the Web shots
// workflow, the set "role-marks" of web-shots-fixtures.mjs: a made-up player
// with every one of them, for the sidebar, its menu and the phone's drawer.
// "refetch" first.

/** The set for one signed-in test player. */
export const roleMarks = (viewer) => () => ({
	reads: {
		"/api/core/viewer": () => ({
			...viewer,
			contributor: { repos: [{ commits: 3, repo: "titantf/titan" }] },
			plus: true,
			profile: {
				activityStreak: 0,
				avatar: "",
				createdAt: null,
				daily: {},
				id: "test-profile",
				legacyId: null,
				name: viewer.user.name,
				nameColor: "",
				plusUntil: "2099-01-01T00:00:00.000Z",
				score: 0,
				steamId: "0",
				username: null,
			},
			user: { ...viewer.user, role: "admin" },
		}),
	},
	writes: [],
});
