#!/bin/bash
# Make a separate clone of the copy as the fixer left ticket N, with no network except itself. usage: look-box.sh <n>
N=$1; L=/tmp/look/$N; rm -rf $L; mkdir -p $L/{run/db,run/wpcache,snap,log,dl}; cd /tmp/p4
cp -a bin site tickets FIXER.md $L/; cp dl/wp-cli.phar $L/dl/; mkdir $L/tools; cp tools/{keypages.js,compare.py,restore.sh,box-server.js} $L/tools/; cp -a snap/R$N $L/snap/; mkdir $L/out; cp -r out/T$N $L/out/; rm -rf $L/out/T$N/{verify*,second-look*}
H=/home/vinta; A=(); for d in $H/.claude $H/.council-worktrees $H/vintinuum-data $H/vintinuum $H/.council-rescue $H/.codex $H/.codex-oauth $H/.codex-apikey; do [ -d $d ] && A+=(--tmpfs $d); done
setsid bwrap --unshare-net --unshare-pid --bind / / --dev /dev --proc /proc --tmpfs /tmp --bind $L /tmp/p4 "${A[@]}" --tmpfs /mnt --chdir /tmp/p4 bash -c '
/usr/bin/mariadb-install-db --no-defaults --datadir=/tmp/p4/run/db --auth-root-authentication-method=normal --skip-test-db --innodb-log-file-size=16M >/tmp/idb.log 2>&1
bin/start-site.sh; S="mysql --no-defaults -uroot --socket=/tmp/p4/run/db.sock"; $S -e "create database wp; create user wp@localhost identified by \"practice-only\"; grant all on wp.* to wp@localhost"
tools/restore.sh R'$N'; rm -rf snap; curl -s -o /dev/null http://127.0.0.1:18473/; touch /tmp/p4/READY; exec node tools/box-server.js' </dev/null >$L/box.log 2>&1 &
for i in $(seq 90); do [ -f $L/READY ] && break; sleep 1; done
sleep 1
