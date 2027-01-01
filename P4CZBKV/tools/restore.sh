#!/bin/bash
# put a saved state back. usage: restore.sh <name>
B=/tmp/p4; D=$B/snap/$1; [ -f $D/db.sql ] || exit 1
mysql --no-defaults -uroot --socket=$B/run/db.sock -e 'drop database wp; create database wp character set utf8mb4'; mysql --no-defaults -uroot --socket=$B/run/db.sock wp < $D/db.sql
W=$B/site/wp-content; rm -rf $W/plugins/marlow-site-kit $W/themes/marlow $W/mu-plugins $W/uploads/elementor
cp -a $D/content/marlow-site-kit $W/plugins/; cp -a $D/content/marlow $W/themes/; cp -a $D/content/mu-plugins $W/; cp -a $D/content/elementor $W/uploads/; cp $D/content/wp-config.php $B/site/
