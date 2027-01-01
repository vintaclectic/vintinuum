#!/bin/sh
set -eu
script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec "${WP_CLI:-/tmp/p4/bin/wp}" "$@" eval-file "$script_dir/change-projects-option.php" 9 6
