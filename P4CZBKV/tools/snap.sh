#!/bin/bash
# save the whole state of the practice copy: every database row and a fingerprint of every file. usage: snap.sh <name>
B=/tmp/p4; D=$B/snap/$1; mkdir -p $D
mysqldump --no-defaults -uroot --socket=$B/run/db.sock --skip-extended-insert --order-by-primary --skip-dump-date --skip-comments --hex-blob wp | sed 's/ AUTO_INCREMENT=[0-9]*//' > $D/db.sql
(cd $B/site && find . -type f -print0 | sort -z | xargs -0 sha256sum) > $D/files.txt
rm -rf $D/content; mkdir $D/content; cp -a $B/site/wp-content/{plugins/marlow-site-kit,themes/marlow,mu-plugins} $D/content/; cp -a $B/site/wp-content/uploads/elementor $D/content/ 2>/dev/null; cp $B/site/wp-config.php $D/content/
