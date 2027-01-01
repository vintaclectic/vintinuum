#!/usr/bin/env bash
set -euo pipefail
folder=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
exec "${WP_CLI:-/tmp/p4/bin/wp}" eval-file "$folder/change.php" apply
