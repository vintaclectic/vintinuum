#!/bin/bash
# Automatic tests after a try: undo, confirm the old state, reapply, compare pages, re-run the site check. usage: verify.sh <n>
N=$1; P=S$((N-1)); B=/tmp/p4; O=$B/out/T$N; V=$O/verify; mkdir -p $V; cd $B
run(){ $B/tools/fixer-box.sh bash -c "cd $O && $1" > $V/$2.txt 2>&1; echo $? > $V/$2.exit; }
warm(){ for u in / /services/ /about/ /projects/ /projects/page/2/ /journal/ /contact/; do curl -s -o /dev/null http://127.0.0.1:18473$u; done; }
S=$(date +%s)
warm; tools/snap.sh A$N; python3 tools/statediff.py $P A$N > $V/1-changed-by-fix.txt
run "node check.js" check-fixed; node tools/keypages.js run/A$N > /dev/null
run "bash undo.sh" undo; run "node check.js" check-undone; warm; tools/snap.sh U$N; python3 tools/statediff.py $P U$N > $V/2-left-after-undo.txt; node tools/keypages.js run/U$N > /dev/null
run "bash apply.sh" reapply; run "node check.js" check-reapplied; warm; tools/snap.sh R$N; python3 tools/statediff.py A$N R$N > $V/3-differs-after-reapply.txt
run "bash apply.sh" apply-twice; warm; tools/snap.sh S$N; python3 tools/statediff.py A$N S$N > $V/4-differs-after-everything.txt
python3 tools/compare.py run/S$((N-1)) run/A$N > $V/pages-before-after.txt; python3 tools/compare.py run/S$((N-1)) run/U$N > $V/pages-before-undone.txt; rm -rf run/S$N; cp -r run/A$N run/S$N
node tools/site-check/check.js --site practice --sites $B/tools/sites.local.json --out run/check-S$N | tail -1 > $V/site-check.txt
/tmp/sealed/grade.sh $V/sealed.json > $V/sealed.txt 2>&1
E=$(date +%s); echo "{\"automatic_seconds\":$((E-S))}" > $V/time.json
echo "exits: fixed $(cat $V/check-fixed.exit) undo $(cat $V/undo.exit) undone $(cat $V/check-undone.exit) reapply $(cat $V/reapply.exit) reapplied $(cat $V/check-reapplied.exit) again $(cat $V/apply-twice.exit)"; tail -n 20 $V/[1-4]-*.txt $V/pages-*.txt | command grep -v ' same$'; cat $V/site-check.txt $V/sealed.txt
