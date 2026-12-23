#!/usr/bin/env bash
# Staff two-step sign-in (#484): runs dist/two-step.mjs from a release image, as
# the live server does (docs/ops/two-step-sign-in.md), on a throwaway MongoDB
# with made-up accounts, and reads back what each step wrote.
#   scripts/ci/two-step-image.sh hype-server:<sha7>
# Used by .github/workflows/two-step-image.yml.
set -euo pipefail

image="$1"
# The API settings of the compose example, as in ci.yml's image job.
flags=(--read-only --user 10001:10001 --cap-drop ALL
	--security-opt no-new-privileges:true --tmpfs /tmp:size=64m)
settings="$(mktemp)"
cat > "$settings" << 'ENV'
NODE_ENV=production
HOST=0.0.0.0
PORT=3000
DATABASE_URL=mongodb://mongo:27017/hype?replicaSet=rs0
BETTER_AUTH_SECRET=ci-only-secret-0123456789abcdef0123456789abcdef
BETTER_AUTH_URL=http://localhost:3001
CORS_ORIGIN=http://localhost:3001
POLAR_SUCCESS_URL=http://localhost:3001/success
CLIENT_IP_HEADER=x-real-ip
JOBS_ENABLED=false
ENV

# Made up: the moderator who lost the phone, one who did not, and an owner with
# nothing set up.
LOST=76561190000000001

server() {
	docker run --rm --network hype "${flags[@]}" --env-file "$settings" "$image" bun "$@"
}

step() {
	echo
	echo "== $1"
}

# Runs the two-step script, shows what it says and expects each given line.
two_step() {
	local options="$1" said line
	shift
	# shellcheck disable=SC2086 # the options are words
	said="$(server dist/two-step.mjs $options 2>&1)" || {
		echo "$said"
		echo "FAILED: two-step $options" >&2
		return 1
	}
	echo "$said"
	for line in "$@"; do
		grep -qF "two-step: $line" <<< "$said" || {
			echo "FAILED: two-step $options did not say: $line" >&2
			return 1
		}
	done
}

# Runs JavaScript in the database; a failed `check` ends the script.
PRELUDE='
const lost = ObjectId("65a000000000000000000001");
const safe = ObjectId("65a000000000000000000002");
const owner = ObjectId("65a000000000000000000003");
const of = (userId) => ({
	notes: db.notifications.countDocuments({ recipientId: userId }),
	proofs: db.two_step_proofs.countDocuments({ userId }),
	sessions: db.session.countDocuments({ userId }),
	set: db.two_step.findOne({ userId }),
});
const check = (what, ok) => {
	if (!ok) throw new Error("FAILED: " + what);
	print("ok: " + what);
};
'
database() {
	docker exec mongo mongosh --quiet hype --eval "$PRELUDE$1"
}
rows() {
	database '
		for (const name of ["user", "session", "device_sessions", "two_step", "two_step_proofs", "two_step_policy", "notifications", "server_logs"]) {
			print(name + " " + EJSON.stringify(db.getCollection(name).find().sort({ _id: 1 }).toArray()));
		}
	' | sha256sum
}

step "The image"
docker image inspect -f '{{.Id}} commit {{index .Config.Labels "hype.commit"}}' "$image"

step "Indexes, then the made-up accounts"
server dist/sync-indexes.mjs > /dev/null
database '
	const now = new Date();
	const later = new Date(now.getTime() + 7 * 86400000);
	const person = (_id, n, role) => ({
		_id, createdAt: now, email: "p" + n + "@mail.example", emailVerified: false,
		name: "Made up " + n, role, steamId: "7656119000000000" + n, updatedAt: now,
	});
	db.user.insertMany([person(lost, 1, "mod"), person(safe, 2, "mod"), person(owner, 3, "root")]);
	for (const [userId, n] of [[lost, 1], [safe, 2]]) {
		db.two_step.insertOne({
			app: { enabledAt: now, lastStep: 1, secretEnc: "made-up" }, createdAt: now, failures: 2,
			passkeys: [{ _id: ObjectId(), createdAt: now, credentialId: "made-up-" + n, name: "Key", publicKey: "made-up" }],
			recoveryCodes: [{ hash: "a", usedAt: null }, { hash: "b", usedAt: null }],
			recoveryMadeAt: now, updatedAt: now, userId,
		});
		const { insertedId } = db.session.insertOne({ createdAt: now, expiresAt: later, token: "made-up-" + n, updatedAt: now, userId });
		db.two_step_proofs.insertOne({ confirmedAt: now, createdAt: now, expiresAt: later, sessionId: String(insertedId), updatedAt: now, userId });
	}
	for (const userId of [lost, safe]) {
		const { proofs, sessions, set } = of(userId);
		check("a moderator with an app, a passkey, codes, a session and a check", set.app && set.passkeys.length === 1 && set.recoveryCodes.length === 2 && sessions === 1 && proofs === 1);
	}
'

step "Status"
two_step "" "the rule is off" "root: 0 of 1 have" "mod: 2 of 2 have" "0 owner roles end on a date"

step "Reset and switch on, as dry runs: nothing changes"
before="$(rows)"
two_step "--reset $LOST --reason lost-phone" "would reset one mod account (second step set up: yes)"
two_step "--on" "would switch the rule on now and tell 1 people"
[ "$before" = "$(rows)" ] || { echo "FAILED: a dry run changed a row" >&2; exit 1; }
echo "ok: every row is as before"

step "Reset"
two_step "--reset $LOST --reason lost-phone --write" "reset one mod account, 1 sessions signed out" "mod: 1 of 2 have"
database '
	const { notes, proofs, sessions, set } = of(lost);
	check("app, passkeys and recovery codes are gone", set.app === null && set.passkeys.length === 0 && set.recoveryCodes.length === 0 && set.recoveryMadeAt === null && set.failures === 0);
	const hours = (set.noEmailUntil - Date.now()) / 3600000;
	check("no code by email for 24 hours", hours > 23.9 && hours <= 24);
	check("signed out, and the check is gone", sessions === 0 && proofs === 0);
	check("one notification", notes === 1 && db.notifications.countDocuments() === 1);
	check("one staff log line", db.server_logs.countDocuments() === 1 && /reset the two-step sign-in/.test(db.server_logs.findOne().message));
	const other = of(safe);
	check("the other moderator keeps everything", other.set.app && other.set.passkeys.length === 1 && other.set.recoveryCodes.length === 2 && other.sessions === 1 && other.proofs === 1 && other.notes === 0);
	check("the rule is still off", db.two_step_policy.countDocuments() === 0);
'

step "Switch on"
two_step "--on" "would switch the rule on now and tell 2 people"
two_step "--on --write" "switched on, told 2" "the rule is on since"
database '
	check("the rule is there", db.two_step_policy.countDocuments() === 1 && db.two_step_policy.findOne({ _id: "staff" }).enforceAt <= new Date());
	check("told: the owner and the moderator without a second step", of(owner).notes === 1 && of(lost).notes === 2 && of(safe).notes === 0);
	check("nobody else is signed out", of(safe).sessions === 1);
'
two_step "" "the rule is on since"

step "Switch on again: refused"
if again="$(server dist/two-step.mjs --on --write 2>&1)"; then
	echo "FAILED: a second --on went through" >&2
	exit 1
fi
grep -F "The rule is on already" <<< "$again"

step "Switch off"
two_step "--off --write" "switched off" "the rule is off"
database '
	check("the rule is gone", db.two_step_policy.countDocuments() === 0);
	check("what people set up stays", of(safe).set.app && of(safe).set.passkeys.length === 1);
'

echo
echo "PASSED: dist/two-step.mjs of $image"
