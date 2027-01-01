#!/bin/bash
# second look in its own clone, so nothing it does can touch the working copy. usage: look.sh <n>
/tmp/p4/tools/look-box.sh $1; [ -S /tmp/look/$1/box.sock ] || { echo no box; cat /tmp/look/$1/box.log; exit 1; }
~/.claude/council-loop/bin/vintkey exec provider:xai=XAI_API_KEY -- node /tmp/p4/tools/second-look.js $1; node /tmp/p4/tools/box-run.js $1 QUIT; sleep 1; rm -rf /tmp/look/$1
