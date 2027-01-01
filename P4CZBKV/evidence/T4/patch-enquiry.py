#!/usr/bin/env python3
"""Change only the return statement in the Marlow enquiry shortcode."""

import argparse
import fcntl
import os
from pathlib import Path
import stat
import tempfile

OLD = b"""add_shortcode( 'mf_enquiry', function () {
\twp_enqueue_script( 'mf-enquiry' );
\treturn mf_fragment( 'enquiry_form', 'mf_enquiry_form_html', WEEK_IN_SECONDS );
} );"""
NEW = OLD.replace(
    b"mf_fragment( 'enquiry_form', 'mf_enquiry_form_html', WEEK_IN_SECONDS )",
    b"mf_enquiry_form_html()",
)


def patch(path, action):
    source, target = (OLD, NEW) if action == "apply" else (NEW, OLD)
    directory = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY)
    try:
        fcntl.flock(directory, fcntl.LOCK_EX)
        metadata = path.lstat()
        if not stat.S_ISREG(metadata.st_mode):
            raise ValueError("Expected a regular plugin file.")
        original = path.read_bytes()
        if original.count(target) == 1 and source not in original:
            print(f"{path}: already {'applied' if action == 'apply' else 'undone'}.")
            return
        if original.count(source) != 1 or target in original:
            raise ValueError("Expected one matching enquiry shortcode. The file was left alone.")

        with tempfile.NamedTemporaryFile(dir=path.parent, prefix=".enquiry-", delete=False) as handle:
            temporary = Path(handle.name)
        try:
            temporary.write_bytes(original.replace(source, target, 1))
            owner = temporary.stat()
            if (owner.st_uid, owner.st_gid) != (metadata.st_uid, metadata.st_gid):
                os.chown(temporary, metadata.st_uid, metadata.st_gid)
            temporary.chmod(stat.S_IMODE(metadata.st_mode))
            current = path.lstat()
            if (current.st_ino != metadata.st_ino
                    or current.st_ctime_ns != metadata.st_ctime_ns
                    or path.read_bytes() != original):
                raise ValueError("The plugin file changed during the operation. Retry after reviewing it.")
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)
        print(f"{path}: {'applied' if action == 'apply' else 'undone'}.")
    finally:
        os.close(directory)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("apply", "undo"))
    parser.add_argument("site_root", nargs="?", type=Path, default=Path("/tmp/p4/site"))
    args = parser.parse_args()
    path = args.site_root / "wp-content/plugins/marlow-site-kit/inc/enquiry.php"
    try:
        patch(path, args.action)
    except (OSError, ValueError) as error:
        parser.exit(1, f"Refused to change {path}: {error}\n")
