#!/bin/bash
# Sourced by the tests that run a real TF2 server on a throwaway GitHub-hosted runner, as root; never run alone and never
# on a live server. tf2_server puts the packages, the user tf2 and TF2's own server (app 232250) on the runner, and
# tf2_sourcemod adds Metamod and SourceMod and compiles a test plugin. The caller has say and die.
T=/srv/tf2 SRV=/srv/tf2/server TF=/srv/tf2/server/tf
as_tf2() { runuser -u tf2 -- env HOME=$T "$@"; }

tf2_server() { # more packages
	say "packages"
	export DEBIAN_FRONTEND=noninteractive
	rm -rf /usr/share/dotnet /usr/local/lib/android /opt/ghc /opt/hostedtoolcache/CodeQL  # room for the game
	dpkg --add-architecture i386
	timeout -k 15 600 apt-get -o DPkg::Lock::Timeout=300 -o Acquire::Retries=3 update -qq
	timeout -k 15 600 apt-get -o DPkg::Lock::Timeout=300 -o Acquire::Retries=3 install -y -qq lib32gcc-s1 lib32stdc++6 libcurl4-gnutls-dev:i386 \
		libtinfo5:i386 libncurses5:i386 libsdl2-2.0-0:i386 jq unzip "$@" >/dev/null
	useradd -m -d $T -s /bin/bash tf2
	as_tf2 mkdir -p $T/steamcmd $T/.steam/sdk32
	say "TF2 (app 232250)"
	curl -fsSL --retry 3 --max-time 120 https://steamcdn-a.akamaihd.net/client/installer/steamcmd_linux.tar.gz | as_tf2 tar -xz -C $T/steamcmd
	# It takes 7 to 11 minutes. A download that stands still is stopped, and the next try goes on from there.
	for try in 1 2 3; do
		as_tf2 timeout -k 15 900 $T/steamcmd/steamcmd.sh +force_install_dir $SRV +login anonymous +app_update 232250 +quit >/tmp/steamcmd.log 2>&1 && [[ -f $TF/steam.inf ]] && break
		echo "try $try of the TF2 download did not finish: $(tail -n 1 /tmp/steamcmd.log)"
		sleep 15
	done
	[[ -f $TF/steam.inf ]] || { tail -n 30 /tmp/steamcmd.log; die "no TF2"; }
	as_tf2 ln -sf $T/steamcmd/linux32/steamclient.so $T/.steam/sdk32/steamclient.so
	grep PatchVersion $TF/steam.inf
}

tf2_sourcemod() { # repo root, plugin source, compiled plugin
	say "Metamod, SourceMod and $(basename "$2")"
	export VENDOR_CACHE=/var/cache/titan-vendor
	for a in metamod sourcemod; do bash "$1/game/scripts/vendor.sh" fetch $a $TF; done
	rm -f $TF/addons/sourcemod/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
	(cd "$(dirname "$2")" && $TF/addons/sourcemod/scripting/spcomp64 "$(basename "$2")" -o"$3") || die "$(basename "$2") does not compile"
}
