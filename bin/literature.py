#!/usr/bin/env python3
"""JSON CLI. DSH runs this via fixed argv, never through a shell.

--host-approved is an adapter-only capability: the restricted DSH preset has no
shell and never exposes this flag as a model argument. It is NOT an OS security
boundary against an administrator who can execute this file independently.
"""
from __future__ import annotations

import argparse
import contextlib
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from literature_workbench.core import Library, WorkbenchError, MAX_JSON, default_root

ACTIONS = ["init", "status", "list", "read", "save-candidate", "save-reading",
           "save-digest", "save-project", "list-projects", "link-project",
           "export-bibtex", "settings", "save-settings", "prepare-archive", "inspect-plan", "archive"]


def main(argv=None):
    parser = argparse.ArgumentParser(description="受控文献工作台：JSON 输入/输出；资料只同步 vault/。")
    parser.add_argument("--root", default=str(default_root()), help="Data root (default: $DSH_LITERATURE_ROOT or ~/.local/share/literature-workbench); never the code directory")
    parser.add_argument("--vault", default=None, help=argparse.SUPPRESS)
    parser.add_argument("--host-approved", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("--read-only", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("action", choices=ACTIONS)
    args = parser.parse_args(argv)
    try:
        if args.host_approved and args.action != "archive":
            raise WorkbenchError("invalid_input", "Host approval applies only to archive")
        payload = sys.stdin.buffer.read(MAX_JSON + 1)
        if len(payload) > MAX_JSON:
            raise WorkbenchError("too_large", "JSON request exceeds 2 MB")
        try:
            data = json.loads(payload) if payload.strip() else {}
        except (ValueError, UnicodeDecodeError):
            raise WorkbenchError("invalid_input", "Input must be UTF-8 JSON")
        if args.read_only and args.action not in {"status", "list", "read", "list-projects", "settings", "inspect-plan"}:
            raise WorkbenchError("read_only", "This operation is not available in a read-only host session")
        library = Library(args.root, vault=args.vault)
        approved = args.host_approved
        if args.action == "archive" and not approved:
            # /dev/tty is distinct from JSON stdin; unattended runs must fail closed.
            with contextlib.ExitStack() as stack:
                try:
                    tty_in = stack.enter_context(open("/dev/tty", "r", encoding="utf-8"))
                    tty_out = stack.enter_context(open("/dev/tty", "w", encoding="utf-8"))
                except OSError:
                    raise WorkbenchError("approval_required", "No interactive terminal: archive requires the DSH host approval gate")
                plan = library.run("inspect-plan", data)
                # Defense in depth: never emit terminal controls from an imported field.
                visible = "".join(f"\\u{ord(c):04x}" if ((ord(c) < 32 and c not in "\n\t") or 127 <= ord(c) <= 159
                                  or c in "\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069\u200e\u200f") else c for c in plan["preview"])
                tty_out.write(f"\n目标：{plan['target']}\nSHA256：{plan['content_sha256']}\n\n{visible}\n")
                tty_out.write(f"\n请输入完整计划编号以确认归档（其他输入取消）：{plan['plan_id']}\n> ")
                tty_out.flush()
                approved = tty_in.readline().strip() == plan["plan_id"]
        result = library.run(args.action, data, human_approved=approved, readonly=args.read_only)
        print(json.dumps({"ok": True, "data": result}, ensure_ascii=False, allow_nan=False))
        return 0
    except WorkbenchError as exc:
        print(json.dumps({"ok": False, "error": {"code": exc.code, "message": exc.message}}, ensure_ascii=False))
        return 2
    except (OSError, ValueError, TypeError, KeyError) as exc:
        # No traceback or silent success on corrupt input/state.
        print(json.dumps({"ok": False, "error": {"code": "operation_failed", "message": str(exc)}}, ensure_ascii=False))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
