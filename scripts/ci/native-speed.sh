#!/usr/bin/env bash
# The slow parts of native-speed.yml (#1459), before the measuring itself
# (native-speed.mjs):
#   build     a release APK of apps/native as before.apk; with a
#             $SPEED_DIR/change.patch also after.apk, from the changed code
#   emulator  a headless Android phone, started and awake
#   restart   the same phone again, after it hung or went offline
# Needs SPEED_DIR, and a GitHub Ubuntu runner (it removes tools to make room).
set -euo pipefail

android_sdk() {
	sdkmanager="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
	(yes || true) | "$sdkmanager" --licenses > /dev/null
}

# build_apk <name>
build_apk() {
	bun install --frozen-lockfile
	(
		cd apps/native
		# The signed-out live site. `NODE_ENV` as in eas.json's production build.
		export NODE_ENV=production
		export EXPO_PUBLIC_SERVER_URL=https://titan.tf
		export EXPO_PUBLIC_SITE_URL=https://titan.tf
		bunx expo prebuild --platform android --no-install
		cd android
		# The emulator's processor only. `--rerun`: Gradle does not see changes in
		# packages/, so the code bundle is always made again.
		./gradlew --no-daemon --console=plain \
			-PreactNativeArchitectures=x86_64 \
			-Dorg.gradle.jvmargs="-Xmx4g -XX:MaxMetaspaceSize=1g" \
			:app:createBundleReleaseJsAndAssets --rerun :app:assembleRelease
	)
	cp apps/native/android/app/build/outputs/apk/release/app-release.apk "$SPEED_DIR/$1.apk"
	ls -l "$SPEED_DIR/$1.apk"
}

build() {
	# React Native 0.88 builds with Java 17.
	export JAVA_HOME="${JAVA_HOME_17_X64:-$JAVA_HOME}"
	sudo rm -rf /usr/share/dotnet /opt/ghc /usr/local/.ghcup
	android_sdk
	build_apk before
	[ -s "$SPEED_DIR/change.patch" ] || return 0
	# Prebuild may have touched package.json; android/ is ignored by git and stays.
	git reset -q --hard
	git apply --index --binary "$SPEED_DIR/change.patch"
	build_apk after
	if cmp -s "$SPEED_DIR/before.apk" "$SPEED_DIR/after.apk"; then
		echo "::error::The change gives the same app, so there is nothing to compare."
		exit 1
	fi
}

emulator() {
	local image="system-images;android-35;google_apis;x86_64"
	echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm4all.rules > /dev/null
	sudo udevadm control --reload-rules
	sudo udevadm trigger --name-match=kvm
	# The image is big and the apps are built.
	sudo rm -rf "$ANDROID_HOME/ndk"
	android_sdk
	"$sdkmanager" --install emulator platform-tools "$image" > /dev/null
	mkdir -p "$ANDROID_AVD_HOME"
	echo no | "$ANDROID_HOME/cmdline-tools/latest/bin/avdmanager" create avd --name speed --package "$image" --device pixel_6
	echo "$ANDROID_HOME/platform-tools" >> "$GITHUB_PATH"
	boot
}

# Starts the phone and waits until it can be used.
boot() {
	local log="$SPEED_DIR/out/emulator.log"
	mkdir -p "$SPEED_DIR/out"
	nohup "$ANDROID_HOME/emulator/emulator" -avd speed -no-window -no-audio -no-boot-anim \
		-no-snapshot -gpu swiftshader_indirect -memory 4096 >> "$log" 2>&1 < /dev/null &
	local adb="$ANDROID_HOME/platform-tools/adb"
	for _ in $(seq 1 120); do
		if [ "$("$adb" shell getprop sys.boot_completed 2> /dev/null | tr -d '\r')" = 1 ]; then
			"$adb" shell input keyevent KEYCODE_WAKEUP
			"$adb" shell wm dismiss-keyguard
			"$adb" shell svc power stayon true
			# "Launcher isn't responding" windows would cover the app.
			"$adb" shell settings put global hide_error_dialogs 1
			# The pixel_6 layout with fewer pixels: the runner draws in software.
			"$adb" shell wm size 720x1600
			"$adb" shell wm density 280
			return 0
		fi
		sleep 5
	done
	tail -n 40 "$log"
	return 1
}

restart() {
	pkill -9 -f qemu-system || true
	"$ANDROID_HOME/platform-tools/adb" kill-server || true
	sleep 3
	# What a killed phone leaves behind: it would count as still running.
	rm -rf "$ANDROID_AVD_HOME"/speed.avd/*.lock
	boot
}

# avdmanager and the emulator look for the phone in different folders unless told.
export ANDROID_AVD_HOME="$RUNNER_TEMP/avd"

case "${1:-}" in
	build) build ;;
	emulator) emulator ;;
	restart) restart ;;
	*)
		echo "usage: native-speed.sh build|emulator|restart" >&2
		exit 64
		;;
esac
