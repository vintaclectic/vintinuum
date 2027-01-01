#!/bin/sh
set -eu
here=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
cli=${WP_CLI:-wp}
if [ -z "${WP_CLI:-}" ] && [ "$here" = /tmp/p4/out/T5 ]; then
    cli=/tmp/p4/bin/wp
fi
exec "$cli" eval-file "$here/repair.php" apply "$@"
