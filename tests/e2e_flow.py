#!/usr/bin/env python3
"""Full end-to-end run in a throwaway /tmp library, including a real TTY approval.

Run manually (it is not picked up by unittest discovery):

    python3 tests/e2e_flow.py

It exercises init -> attach Obsidian vault -> candidate -> reading -> project
descriptor -> independent link -> digest -> citation -> prepare archive ->
actual terminal approval (reject then accept) -> export BibTeX -> read-only
zero-write checks. Exits non-zero on any failed check.
"""
import json
import os
import pty
import select
import shutil
import signal
import subprocess
import sys
import tempfile
import time
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
CLI = str(BASE_DIR / "bin/literature.py")
base = Path(tempfile.mkdtemp(prefix="lit-e2e-", dir="/tmp"))
root, vault = base / "workbench", base / "MyVault"
vault.mkdir(); (vault / ".obsidian").mkdir()
(vault / "我的笔记.md").write_text("# 我自己的笔记\n")
failures = []


def check(label, condition, detail=""):
    print(("  PASS  " if condition else "  FAIL  ") + label + (f"  {detail}" if detail else ""))
    if not condition:
        failures.append(label)


def cli(action, data=None, **opts):
    argv = [sys.executable, CLI, "--root", str(root)]
    if opts.get("readonly"):
        argv.append("--read-only")
    argv.append(action)
    result = subprocess.run(argv, input=json.dumps(data or {}), text=True,
                            capture_output=True, timeout=60)
    envelope = json.loads(result.stdout)
    assert result.returncode == (0 if envelope["ok"] else 2), (result.returncode, result.stdout)
    return envelope


def tty_archive(plan_id, answer):
    """Run the real /dev/tty confirmation path: JSON on stdin, prompt on a PTY."""
    json_read, json_write = os.pipe()
    child, terminal = pty.fork()
    if child == 0:
        os.close(json_write)
        os.dup2(json_read, 0)
        os.close(json_read)
        os.execv(sys.executable, [sys.executable, CLI, "--root", str(root), "archive"])
    os.close(json_read)
    os.write(json_write, json.dumps({"plan_id": plan_id}).encode())
    os.close(json_write)
    output, sent = bytearray(), False
    deadline = time.monotonic() + 20
    while time.monotonic() < deadline:
        if select.select([terminal], [], [], 0.2)[0]:
            try:
                chunk = os.read(terminal, 65536)
            except OSError:
                chunk = b""
            if not chunk:
                break
            output.extend(chunk)
            if not sent and b"> " in output:
                os.write(terminal, answer.encode() + b"\n")
                sent = True
        ended, _ = os.waitpid(child, os.WNOHANG)
        if ended:
            while select.select([terminal], [], [], 0)[0]:
                try:
                    os.read(terminal, 65536)
                except OSError:
                    break
            break
    else:
        os.kill(child, signal.SIGKILL)
        os.waitpid(child, 0)
    os.close(terminal)
    text = output.decode("utf-8", "replace")
    return json.loads(text[text.rindex('{"ok"') : text.rindex("}") + 1])


print(f"临时目录: {base}\n")
print("1. 初始配置")
check("默认未配置、standalone", cli("settings", readonly=True)["data"]["vault_mode"] == "standalone")
check("初始化创建独立库", cli("init")["data"]["vault_mode"] == "standalone")

print("2. 接入 Obsidian 库")
check("写入库路径", cli("save-settings", {"vault": str(vault)})["data"]["vault_mode"] == "attached")
init = cli("init")["data"]
check("资料目录进入库内", (vault / "Literature/20-papers").is_dir())
check("state 留在库外", not (vault / "state").exists())
check("不写 .stignore", not (vault / ".stignore").exists())
check("不改原有笔记", (vault / "我的笔记.md").read_text() == "# 我自己的笔记\n")
check("拒绝相对路径", cli("save-settings", {"vault": "relative/x"})["error"]["code"] == "invalid_input")

print("3. 保存论文与阅读稿")
paper = {
    "title": "FICTIONAL end-to-end fixture, not a real paper",
    "authors": ["Fixture, Ada", "Example, Bob"], "year": 2025, "venue": "Fictional Venue",
    "doi": "10.1234/fictional-e2e-fixture",
    "abstract": "We propose a fictional retrieval policy. It reduces latency in a fictional benchmark.",
    "topics": ["retrieval"],
}
pid = cli("save-candidate", paper)["data"]["paper_id"]
check("候选保存", pid.startswith("p-"), pid)
check("重复候选幂等", cli("save-candidate", paper)["data"]["paper_id"] == pid and cli("save-candidate", paper)["data"]["duplicate"])
reading = cli("save-reading", {
    "paper_id": pid, "source_level": "abstract_only",
    "summary": "虚构摘要级阅读，仅用于流程验证。",
    "methods": "摘要未提供方法细节。", "limitations": "仅摘要，无法判断。",
    "claims": [{"claim": "声称降低延迟", "evidence": "It reduces latency in a fictional benchmark.", "locator": "abstract"}],
})["data"]["reading_id"]
check("阅读稿保存", reading.startswith("reading-"), reading)

print("4. 项目描述与关联")
project = {"project_id": "fixture-project", "name": "虚构流程项目",
           "research_question": "虚构问题：检索策略是否值得评估？", "keywords": ["retrieval"]}
rev = cli("save-project", project)["data"]["revision_id"]
check("项目版本", rev.startswith("project-"), rev)
check("重存旧内容不回滚", cli("save-project", project)["data"]["duplicate"]
      and cli("read", {"project_id": "fixture-project"})["data"]["project"]["revision_id"] == rev)
link = cli("link-project", {"project_id": "fixture-project", "paper_id": pid,
                            "relevance_reason": "虚构流程中的方法对照。", "relation": "method"})["data"]
check("独立关联", link["link_id"].startswith("project-link-") and link["project_revision_id"] == rev)
check("按项目筛选", cli("list", {"project_id": "fixture-project"})["data"]["total"] == 1)
check("项目简报", cli("save-digest", {"title": "虚构流程简报", "body": "仅流程验证。", "paper_ids": [pid],
                                     "project_id": "fixture-project"})["ok"])

print("5. 引用信息")
citation = cli("read", {"paper_id": pid})["data"]["citation"]
check("引用键", citation["citekey"] == "Fixture2025Fictional", citation["citekey"])
check("双链", citation["obsidian_link"] == f"[[{citation['citekey']}]]")
check("BibTeX 含 DOI", "10.1234/fictional-e2e-fixture" in citation["bibtex"])

print("6. 归档（真实终端审批）")
plan = cli("prepare-archive", {"paper_id": pid, "reading_id": reading})["data"]
check("预览含引用节", "## 引用" in plan["preview"] and citation["citekey"] in plan["preview"])
rejected = tty_archive(plan["plan_id"], "wrong-answer")
check("错误答复被拒", rejected["ok"] is False and rejected["error"]["code"] == "approval_required")
check("拒绝后未写入", not (vault / f"Literature/20-papers/{pid}.md").exists())
approved = tty_archive(plan["plan_id"], plan["plan_id"])
check("正确计划号归档成功", approved["ok"] is True, approved.get("data", {}).get("target", ""))
note = (vault / f"Literature/20-papers/{pid}.md").read_text()
check("笔记含 alias", f'aliases: ["{citation["citekey"]}"]' in note)
check("笔记含 bibtex", "```bibtex" in note and "Fixture, Ada and Example, Bob" in note)
check("笔记保留阅读稿来源", reading in note)

print("7. 引用导出")
export = cli("export-bibtex", {})["data"]
bib = (vault / export["path"]).read_text()
check("导出已归档论文", export["entry_count"] == 1 and citation["citekey"] in bib)
check("重复导出幂等", cli("export-bibtex", {})["data"]["duplicate"] is True)
check("未归档不可导出", cli("export-bibtex", {"paper_ids": ["p-" + "0" * 20]})["error"]["code"] == "not_archived")

print("8. 状态与只读")
status = cli("status", readonly=True)["data"]
check("计数正确", (status["candidate_count"], status["archived_count"], status["project_count"]) == (1, 1, 1),
      str((status["candidate_count"], status["archived_count"], status["project_count"])))
snapshot = {str(p): (p.stat().st_mtime_ns, p.stat().st_size) for p in vault.rglob("*") if p.is_file()}
for action, data in [("status", {}), ("list", {}), ("list-projects", {}), ("read", {"paper_id": pid})]:
    cli(action, data, readonly=True)
after = {str(p): (p.stat().st_mtime_ns, p.stat().st_size) for p in vault.rglob("*") if p.is_file()}
check("只读零写入", snapshot == after)

print("\n9. 库内文件")
for path in sorted(vault.rglob("*")):
    if path.is_file():
        print("   ", path.relative_to(vault).as_posix())

shutil.rmtree(base)
print(f"\n结果: {'全部通过' if not failures else '失败项 ' + ', '.join(failures)}（临时目录已清理）")
sys.exit(1 if failures else 0)
