#!/usr/bin/env bash
set -euo pipefail
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
exec "${WP_CLI:-/tmp/p4/bin/wp}" eval-file "$script_dir/change.php" apply
