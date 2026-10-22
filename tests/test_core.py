"""Offline regression tests; every fixture is fictional and uses a temp vault."""
from __future__ import annotations

import contextlib
import datetime as dt
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

BASE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BASE))
from literature_workbench.core import Library, WorkbenchError, PAPERS, READINGS, ASSETS, CANDIDATES

CANDIDATE = {
    "title": "FICTIONAL TEST ONLY — Adaptive Retrieval",
    "authors": ["Test Author"], "year": 2025,
    "source_url": "https://example.org/fictional-paper",
    "abstract": "This fictional test evaluates retrieval cost. Latency decreased by 10 percent in the toy setting.",
    "publication_status": "unknown", "topics": ["测试"],
}


def two_page_pdf() -> bytes:
    """Minimal valid PDF created in memory, never a real research document."""
    streams = [b"BT /F1 12 Tf 72 720 Td (Fictional evidence on page one.) Tj ET",
               b"BT /F1 12 Tf 72 720 Td (Different evidence on page two.) Tj ET"]
    objects = [b"<< /Type /Catalog /Pages 2 0 R >>",
               b"<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
               b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>",
               b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 7 0 R >>",
               b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    objects += [b"<< /Length " + str(len(s)).encode() + b" >>\nstream\n" + s + b"\nendstream" for s in streams]
    result = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for i, obj in enumerate(objects, 1):
        offsets.append(len(result))
        result += f"{i} 0 obj\n".encode() + obj + b"\nendobj\n"
    xref = len(result)
    result += f"xref\n0 {len(objects)+1}\n0000000000 65535 f \n".encode()
    result += b"".join(f"{o:010d} 00000 n \n".encode() for o in offsets[1:])
    result += f"trailer << /Size {len(objects)+1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return bytes(result)


class LibraryTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="literature-test-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / "workbench"
        self.lib = Library(self.root)
        self.lib.run("init", {})

    def candidate(self, **overrides):
        return self.lib.run("save-candidate", {**CANDIDATE, **overrides})["paper_id"]

    def reading(self, pid=None, **overrides):
        pid = pid or self.candidate()
        request = {"paper_id": pid, "source_level": "abstract_only", "summary": "虚构摘要级测试，不是真实结论。",
                   "claims": [{"claim": "Only a toy-setting result is reported.",
                               "evidence": "Latency decreased by 10 percent in the toy setting.", "locator": "abstract"}]}
        return self.lib.run("save-reading", {**request, **overrides})

    def plan(self, pid=None):
        pid = pid or self.candidate()
        return self.lib.run("prepare-archive", {"paper_id": pid})

    def assert_error(self, code, action, data, **kwargs):
        with self.assertRaises(WorkbenchError) as cm:
            self.lib.run(action, data, **kwargs)
        self.assertEqual(cm.exception.code, code)

    def change_json(self, path, update):
        value = json.loads(path.read_text())
        update(value)
        path.write_text(json.dumps(value, ensure_ascii=False))

    def test_initial_empty_and_idempotent_init(self):
        self.lib.run("init", {})
        state = self.lib.run("status", {})
        self.assertEqual(state["candidate_count"], 0)
        self.assertEqual(state["archived_count"], 0)
        self.assertFalse(list((self.lib.vault / PAPERS).iterdir()))
        self.assertEqual(os.stat(self.root / "state/approval.key").st_mode & 0o777, 0o600)
        self.assertTrue((self.lib.vault / ".stignore").exists())

    def test_uninitialized_status_has_no_side_effect(self):
        root = Path(self.temp.name) / "absent"
        self.assertFalse(Library(root).run("status", {})["initialized"])
        self.assertFalse(root.exists())

    def test_candidate_is_idempotent_and_not_archived(self):
        pid = self.candidate()
        result = self.lib.run("save-candidate", CANDIDATE)
        self.assertTrue(result["duplicate"])
        self.assertEqual(result["paper_id"], pid)
        self.assertEqual(self.lib.run("status", {})["candidate_count"], 1)
        self.assertFalse((self.lib.vault / PAPERS / f"{pid}.md").exists())

    def test_doi_normalization(self):
        pid = self.candidate(doi="https://doi.org/10.1234/TEST.Record")
        result = self.lib.run("save-candidate", {**CANDIDATE, "doi": "doi:10.1234/test.record", "source_url": "https://example.org/another"})
        self.assertEqual(result["paper_id"], pid)
        self.assertTrue(result["duplicate"])

    def test_arxiv_versions_are_related_not_duplicates(self):
        pid = self.candidate(arxiv_id="2501.12345v1")
        result = self.lib.run("save-candidate", {**CANDIDATE, "arxiv_id": "https://arxiv.org/pdf/2501.12345v3.pdf", "source_url": "https://example.org/version3"})
        self.assertEqual(result["paper_id"], pid)
        self.assertTrue(result["duplicate"])
        self.assertEqual(self.lib.run("read", {"paper_id": pid})["candidate"]["arxiv_version"], "v1")

    def test_arxiv_link_derives_identity(self):
        pid = self.candidate(source_url="https://arxiv.org/abs/2501.12345v2")
        result = self.lib.run("save-candidate", {**CANDIDATE, "arxiv_id": "2501.12345", "source_url": "https://example.org/new"})
        self.assertEqual(result["paper_id"], pid)

    def test_title_similarity_does_not_merge(self):
        a = self.candidate()
        b = self.lib.run("save-candidate", {**CANDIDATE, "source_url": "https://example.org/different"})
        self.assertFalse(b["duplicate"])
        self.assertIn(a, b["title_matches"])

    def test_identity_conflict_fails_closed(self):
        self.candidate(doi="10.1234/test.one", source_url="https://example.org/one")
        self.candidate(arxiv_id="2501.12345", source_url="https://example.org/two")
        self.assert_error("ambiguous_identity", "save-candidate", {**CANDIDATE, "doi": "10.1234/test.one", "arxiv_id": "2501.12345"})

    def test_unknown_approval_fields_rejected(self):
        self.assert_error("invalid_input", "save-candidate", {**CANDIDATE, "approved": True})
        self.assert_error("invalid_input", "archive", {"plan_id": "plan-" + "a"*32, "approved": True}, human_approved=True)

    def test_invalid_fields_rejected(self):
        self.assert_error("invalid_input", "save-candidate", {**CANDIDATE, "authors": "not a list"})
        self.assert_error("invalid_input", "save-candidate", {**CANDIDATE, "doi": "made-up"})
        self.assert_error("invalid_input", "save-candidate", {**CANDIDATE, "year": True})
        self.assert_error("invalid_input", "save-candidate", {**CANDIDATE, "source_url": "file:///etc/passwd"})
        self.assert_error("invalid_input", "save-candidate", {**CANDIDATE, "source_url": "https://secret:password@example.org/paper"})

    def test_list_filters_and_read_selectors(self):
        pid = self.candidate()
        self.assertEqual(self.lib.run("list", {"query": "adaptive"})["total"], 1)
        self.assertEqual(self.lib.run("list", {"query": "missing"})["total"], 0)
        self.assertEqual(self.lib.run("read", {"paper_id": pid})["candidate"]["title"], CANDIDATE["title"])
        self.assert_error("invalid_input", "read", {"paper_id": pid, "path": "Literature/x"})
        self.assert_error("invalid_input", "list", {"limit": True})

    def test_read_is_paginated_and_untrusted(self):
        path = self.lib.vault / ASSETS / "fictional.txt"
        path.write_text("0123456789")
        result = self.lib.run("read", {"path": f"{ASSETS}/fictional.txt", "offset": 2, "max_chars": 3})
        self.assertEqual(result["text"], "234")
        self.assertEqual(result["next_offset"], 5)
        self.assertTrue(result["untrusted_content"])
        self.assert_error("invalid_input", "read", {"path": f"{ASSETS}/fictional.txt", "offset": -1})

    def test_paths_cannot_escape_vault(self):
        for path in ["../state/approval.key", "Literature/../../state/approval.key", "/etc/passwd",
                     "Literature//x", "Literature/./x", "Literature\\x", "Literature/C:/x", "state/approval.key"]:
            with self.subTest(path=path):
                self.assert_error("unsafe_path", "read", {"path": path})

    def test_symlink_reads_and_source_writes_are_rejected(self):
        outside = Path(self.temp.name) / "private.txt"
        outside.write_text("private")
        (self.lib.vault / ASSETS / "link.txt").symlink_to(outside)
        self.assert_error("unsafe_path", "read", {"path": f"{ASSETS}/link.txt"})
        pid = self.candidate()
        self.assert_error("unsafe_path", "save-reading", {"paper_id": pid, "source_level": "full_text", "source_ref": f"{ASSETS}/link.txt", "summary": "x"})

    def test_root_symlink_rejected(self):
        link = Path(self.temp.name) / "alias"
        link.symlink_to(self.root, target_is_directory=True)
        with self.assertRaises(WorkbenchError) as cm:
            Library(link)
        self.assertEqual(cm.exception.code, "unsafe_path")

    def test_archive_directory_symlink_cannot_redirect(self):
        pid = self.candidate()
        plan = self.plan(pid)
        target_dir = self.lib.vault / PAPERS
        # Exact, empty test-owned directory: no production file is removed.
        self.assertEqual(target_dir.resolve(), self.root / "vault" / PAPERS)
        target_dir.rmdir()
        outside = Path(self.temp.name) / "outside"
        outside.mkdir()
        target_dir.symlink_to(outside, target_is_directory=True)
        self.assert_error("unsafe_path", "archive", {"plan_id": plan["plan_id"]}, human_approved=True)
        self.assertEqual(list(outside.iterdir()), [])

    def test_abstract_reading_and_duplicate(self):
        pid = self.candidate()
        result = self.reading(pid)
        again = self.reading(pid)
        self.assertEqual(result["reading_id"], again["reading_id"])
        self.assertTrue(again["duplicate"])
        content = (self.lib.vault / result["path"]).read_text()
        self.assertIn("abstract_only", content)
        self.assertIn("主张与证据", content)

    def test_fabricated_quote_and_page_are_rejected(self):
        pid = self.candidate()
        base = {"paper_id": pid, "source_level": "abstract_only", "summary": "x"}
        self.assert_error("unsupported_evidence", "save-reading", {**base, "claims": [{"claim": "x", "evidence": "99 percent", "locator": "abstract"}]})
        self.assert_error("invalid_locator", "save-reading", {**base, "claims": [{"claim": "x", "evidence": "retrieval cost", "locator": "PDF p.1"}]})

    def test_metadata_cannot_contain_evidence_claim(self):
        pid = self.candidate()
        self.assert_error("unsupported_claim", "save-reading", {"paper_id": pid, "source_level": "metadata_only", "summary": "metadata", "claims": [{"claim": "x", "evidence": "x", "locator": "abstract"}]})

    def test_abstract_must_exist(self):
        pid = self.candidate(abstract="")
        self.assert_error("missing_source", "save-reading", {"paper_id": pid, "source_level": "abstract_only", "summary": "x"})

    def test_fulltext_requires_real_source(self):
        pid = self.candidate()
        self.assert_error("missing_source", "save-reading", {"paper_id": pid, "source_level": "full_text", "summary": "x"})
        self.assert_error("not_found", "save-reading", {"paper_id": pid, "source_level": "full_text", "summary": "x", "source_ref": f"{ASSETS}/absent.txt"})

    def fulltext(self):
        pid = self.candidate()
        ref = f"{ASSETS}/fictional.txt"
        (self.lib.vault / ref).write_text("Section 2: Fictional evidence only. It is not a real paper.")
        request = {"paper_id": pid, "source_level": "full_text", "source_ref": ref, "summary": "虚构全文测试",
                   "claims": [{"claim": "Fixture evidence.", "evidence": "Fictional evidence only.", "locator": "Section 2"}]}
        return pid, ref, request

    def test_text_fulltext_supports_structure_not_pdf_pages(self):
        pid, ref, request = self.fulltext()
        saved = self.lib.run("save-reading", request)
        self.assertEqual(saved["source_level"], "full_text")
        request["claims"][0]["locator"] = "PDF p.1"
        self.assert_error("invalid_locator", "save-reading", request)

    @unittest.skipUnless(shutil.which("pdftotext"), "optional PDF extractor not installed")
    def test_pdf_evidence_page_is_actually_checked(self):
        pid = self.candidate()
        relative = f"{ASSETS}/fictional.pdf"
        (self.lib.vault / relative).write_bytes(two_page_pdf())
        source = self.lib.run("read", {"path": relative})
        self.assertEqual(source["pages"], 2)
        self.assertIn("Fictional evidence", source["text"])
        request = {"paper_id": pid, "source_level": "full_text", "source_ref": relative, "summary": "虚构 PDF",
                   "claims": [{"claim": "fixture", "evidence": "Fictional evidence on page one.", "locator": "PDF p.1"}]}
        self.lib.run("save-reading", request)
        request["claims"][0]["locator"] = "PDF p.2"
        self.assert_error("invalid_locator", "save-reading", request)
        request["claims"][0]["locator"] = "PDF p.99"
        self.assert_error("invalid_locator", "save-reading", request)

    def test_no_approval_means_no_archive(self):
        plan = self.plan()
        self.assert_error("approval_required", "archive", {"plan_id": plan["plan_id"]})
        self.assertFalse((self.lib.vault / plan["target"]).exists())

    def test_archive_exact_snapshot_and_replay_denial(self):
        pid = self.candidate()
        reading = self.reading(pid)
        plan = self.plan(pid)
        checked = self.lib.run("inspect-plan", {"plan_id": plan["plan_id"]})
        self.assertEqual(checked, plan)
        receipt = self.lib.run("archive", {"plan_id": plan["plan_id"]}, human_approved=True)
        actual = (self.lib.vault / receipt["target"]).read_text()
        self.assertEqual(actual, plan["preview"])
        self.assertNotIn("![[", actual)
        self.assertIn("Latency decreased", actual)
        (self.lib.vault / reading["path"]).write_text("edited after approval")
        self.assertEqual((self.lib.vault / receipt["target"]).read_text(), actual)
        self.assert_error("already_committed", "archive", {"plan_id": plan["plan_id"]}, human_approved=True)
        self.assert_error("already_exists", "prepare-archive", {"paper_id": pid})
        self.assertEqual(self.lib.run("list", {"status": "archived"})["total"], 1)

    def test_existing_official_note_never_overwritten(self):
        plan = self.plan()
        target = self.lib.vault / plan["target"]
        target.write_text("human-created content")
        self.assert_error("already_exists", "archive", {"plan_id": plan["plan_id"]}, human_approved=True)
        self.assertEqual(target.read_text(), "human-created content")

    def test_candidate_change_invalidates_plan(self):
        pid = self.candidate()
        plan = self.plan(pid)
        path = self.lib.vault / CANDIDATES / f"{pid}.json"
        self.change_json(path, lambda value: value.update(title="changed"))
        self.assert_error("stale_plan", "archive", {"plan_id": plan["plan_id"]}, human_approved=True)

    def test_reading_json_change_invalidates_plan(self):
        pid = self.candidate()
        reading = self.reading(pid)
        plan = self.plan(pid)
        path = self.lib.vault / READINGS / f"{reading['reading_id']}.json"
        self.change_json(path, lambda value: value.update(summary="changed"))
        self.assert_error("stale_plan", "inspect-plan", {"plan_id": plan["plan_id"]})

    def test_markdown_change_invalidates_plan(self):
        pid = self.candidate()
        reading = self.reading(pid)
        plan = self.plan(pid)
        (self.lib.vault / reading["path"]).write_text("user modified draft")
        self.assert_error("stale_plan", "archive", {"plan_id": plan["plan_id"]}, human_approved=True)

    def test_edited_markdown_before_plan_is_not_ignored(self):
        pid = self.candidate()
        reading = self.reading(pid)
        (self.lib.vault / reading["path"]).write_text("user modified draft")
        self.assert_error("edited_draft", "prepare-archive", {"paper_id": pid})

    def test_fulltext_change_before_and_after_plan(self):
        pid, ref, request = self.fulltext()
        self.lib.run("save-reading", request)
        plan = self.plan(pid)
        (self.lib.vault / ref).write_text("changed source")
        self.assert_error("stale_plan", "archive", {"plan_id": plan["plan_id"]}, human_approved=True)
        self.assert_error("stale_source", "prepare-archive", {"paper_id": pid})

    def test_abstract_change_requires_new_reading(self):
        pid = self.candidate()
        self.reading(pid)
        self.change_json(self.lib.vault / CANDIDATES / f"{pid}.json", lambda value: value.update(abstract="updated abstract"))
        self.assert_error("stale_source", "prepare-archive", {"paper_id": pid})

    def test_tampered_plan_fails_integrity_check(self):
        plan = self.plan()
        path = self.root / "state/plans" / f"{plan['plan_id']}.json"
        self.change_json(path, lambda value: value.update(preview="overwrite something"))
        self.assert_error("invalid_plan", "archive", {"plan_id": plan["plan_id"]}, human_approved=True)

    def test_expired_signed_plan_fails_closed(self):
        plan = self.plan()
        path = self.root / "state/plans" / f"{plan['plan_id']}.json"
        value = json.loads(path.read_text())
        value["expires_at"] = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(seconds=1)).isoformat()
        value["signature"] = self.lib._sign(value)
        path.write_text(json.dumps(value))
        self.assert_error("expired_plan", "archive", {"plan_id": plan["plan_id"]}, human_approved=True)

    def test_sync_conflicts_block_all_mutations(self):
        conflict = self.lib.vault / "Literature/30-notes/note.sync-conflict-20260101-device.md"
        conflict.write_text("retain me")
        self.assertTrue(self.lib.run("status", {})["sync_conflicts"])
        self.assert_error("sync_conflict", "save-candidate", CANDIDATE)
        self.assertEqual(conflict.read_text(), "retain me")

    def test_local_lock_rejects_parallel_operation(self):
        with self.lib._lock():
            self.assert_error("busy", "save-candidate", CANDIDATE)

    def test_digest_validates_references_and_is_immutable(self):
        pid = self.candidate()
        request = {"title": "虚构测试简报", "body": "Not real literature.", "paper_ids": [pid]}
        result = self.lib.run("save-digest", request)
        self.assertTrue(self.lib.run("save-digest", request)["duplicate"])
        (self.lib.vault / result["path"]).write_text("human edit")
        self.assert_error("already_exists", "save-digest", request)
        self.assert_error("not_found", "save-digest", {**request, "paper_ids": ["p-" + "0"*20]})

    def test_frontmatter_escapes_multiline_titles(self):
        pid = self.candidate(title='A title\n---\nstatus: "injected"')
        plan = self.plan(pid)
        self.assertIn('title: "A title\\n---\\nstatus: \\"injected\\""', plan["preview"])
        self.assertEqual(plan["preview"].count("\n---\n"), 1)

    def test_non_regular_file_read_rejected(self):
        path = self.lib.vault / ASSETS / "directory.txt"
        path.mkdir()
        self.assert_error("unsafe_path", "read", {"path": f"{ASSETS}/directory.txt"})

    def test_oversized_read_is_rejected(self):
        path = self.lib.vault / ASSETS / "large.txt"
        with path.open("wb") as stream:
            stream.truncate(50_000_001)
        self.assert_error("too_large", "read", {"path": f"{ASSETS}/large.txt"})


class HardeningTest(unittest.TestCase):
    setUp = LibraryTest.setUp
    candidate = LibraryTest.candidate
    reading = LibraryTest.reading
    plan = LibraryTest.plan
    assert_error = LibraryTest.assert_error
    change_json = LibraryTest.change_json
    fulltext = LibraryTest.fulltext

    def test_control_characters_cannot_spoof_preview(self):
        for payload in ["hidden\x1b[2J", "secret\x1b]52;c;AAAA\x07", "reversed\u202e", "overwrite\rtext"]:
            with self.subTest(payload=repr(payload)):
                self.assert_error("invalid_input", "save-candidate", {**CANDIDATE, "title": payload})
        pid = self.candidate()
        self.assert_error("invalid_input", "save-reading", {"paper_id": pid, "source_level": "abstract_only", "summary": "\x1b[8mhidden"})

    def test_nested_embeds_html_and_executable_fences_are_literal(self):
        malicious = '![[Literature/30-notes/private.md]]\n![image](https://example.org/tracker)\n```dataviewjs\napp.vault\n```\n<img src=x onerror=alert(1)>'
        pid = self.candidate()
        reading = self.reading(pid, summary=malicious, methods=malicious)
        plan = self.plan(pid)
        for content in [(self.lib.vault / reading["path"]).read_text(), plan["preview"]]:
            self.assertNotIn("![[", content)
            self.assertNotIn("![image]", content)
            self.assertNotIn("```dataviewjs", content)
            self.assertNotIn("<img", content)
            self.assertIn("private.md", content)
        digest = self.lib.run("save-digest", {"title": "test", "body": malicious})
        content = (self.lib.vault / digest["path"]).read_text()
        self.assertNotIn("![[", content)
        self.assertNotIn("```dataviewjs", content)
        self.assertNotIn("<img", content)

    def test_structural_locators_require_real_numbered_anchors(self):
        pid, ref, request = self.fulltext()
        for locator in ["configuration", "Figure 999", "Section 999", "Section 2 arbitrary suffix", "Table 9"]:
            request["claims"][0]["locator"] = locator
            self.assert_error("invalid_locator", "save-reading", request)
        request["claims"][0]["locator"] = "Section 2"
        self.lib.run("save-reading", request)

    def test_metadata_placeholder_and_no_analysis(self):
        pid = self.candidate()
        for summary in ["Not assessable from metadata only.", "仅元数据；未取得摘要或全文，无法判断方法、结果和局限。"]:
            self.lib.run("save-reading", {"paper_id": pid, "source_level": "metadata_only", "summary": summary})
        self.assert_error("unsupported_scope", "save-reading", {"paper_id": pid, "source_level": "metadata_only", "summary": "Reported 99 percent gain"})
        for field in ["methods", "limitations", "relevance"]:
            self.assert_error("unsupported_scope", "save-reading", {"paper_id": pid, "source_level": "metadata_only", "summary": "Not assessable from metadata only.", field: "scientific analysis"})

    def test_duplicate_reading_restores_missing_companion(self):
        pid = self.candidate()
        reading = self.reading(pid)
        companion = self.lib.vault / reading["path"]
        expected = companion.read_bytes()
        self.assertEqual(companion.resolve().parent, (self.lib.vault / READINGS).resolve())
        companion.unlink()
        result = self.reading(pid)
        self.assertTrue(result["duplicate"])
        self.assertEqual(companion.read_bytes(), expected)
        self.plan(pid)

    def test_duplicate_reading_never_overwrites_edited_companion(self):
        pid = self.candidate()
        reading = self.reading(pid)
        companion = self.lib.vault / reading["path"]
        companion.write_text("human edit")
        self.assert_error("already_exists", "save-reading", {
            "paper_id": pid, "source_level": "abstract_only", "summary": "虚构摘要级测试，不是真实结论。",
            "claims": [{"claim": "Only a toy-setting result is reported.", "evidence": "Latency decreased by 10 percent in the toy setting.", "locator": "abstract"}]})
        self.assertEqual(companion.read_text(), "human edit")

    def test_large_generated_plan_is_rejected_before_success(self):
        authors = [str(i) + '"' * 990 for i in range(750)]
        pid = self.candidate(authors=authors)
        self.assert_error("plan_too_large", "prepare-archive", {"paper_id": pid})
        self.assertEqual(list((self.root / "state/plans").iterdir()), [])

    def test_every_successful_plan_is_readable(self):
        for count in [1, 10, 100]:
            pid = self.candidate(authors=[str(i) + "Author" * 10 for i in range(count)], source_url=f"https://example.org/boundary-{count}")
            plan = self.plan(pid)
            self.assertEqual(self.lib.run("inspect-plan", {"plan_id": plan["plan_id"]}), plan)

    def test_receipt_write_failure_reports_completed_file_and_recovers(self):
        from unittest.mock import patch
        plan = self.plan()
        original = self.lib._write_json
        def fail_receipt(path, value, private=False):
            if path.parent.name == "commits":
                raise OSError("simulated state disk failure")
            return original(path, value, private=private)
        with patch.object(self.lib, "_write_json", side_effect=fail_receipt):
            result = self.lib.run("archive", {"plan_id": plan["plan_id"]}, human_approved=True)
        self.assertTrue(result["warnings"])
        self.assertEqual((self.lib.vault / plan["target"]).read_text(), plan["preview"])
        status = self.lib.run("status", {})
        self.assertEqual(status["recovered_receipts"], 1)
        self.assert_error("already_committed", "archive", {"plan_id": plan["plan_id"]}, human_approved=True)

    def test_process_interruption_recovers_after_plan_expiry_without_vault_write(self):
        from unittest.mock import patch
        plan = self.plan()
        original = self.lib._write_json
        def interrupt_receipt(path, value, private=False):
            if path.parent.name == "commits":
                raise RuntimeError("simulated abrupt process interruption")
            return original(path, value, private=private)
        with patch.object(self.lib, "_write_json", side_effect=interrupt_receipt):
            with self.assertRaises(RuntimeError):
                self.lib.run("archive", {"plan_id": plan["plan_id"]}, human_approved=True)
        target = self.lib.vault / plan["target"]
        before = target.stat().st_mtime_ns
        plan_path = self.root / "state/plans" / f"{plan['plan_id']}.json"
        value = json.loads(plan_path.read_text())
        value["expires_at"] = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=1)).isoformat()
        value["signature"] = self.lib._sign(value)
        plan_path.write_text(json.dumps(value))
        self.assertEqual(self.lib.run("status", {})["recovered_receipts"], 1)
        self.assertEqual(target.stat().st_mtime_ns, before)
        self.assertEqual(target.read_text(), plan["preview"])

    def test_recovery_never_overwrites_a_differing_target(self):
        from unittest.mock import patch
        plan = self.plan()
        original = self.lib._write_json
        def interrupt_receipt(path, value, private=False):
            if path.parent.name == "commits":
                raise RuntimeError("simulated interruption")
            return original(path, value, private=private)
        with patch.object(self.lib, "_write_json", side_effect=interrupt_receipt):
            with self.assertRaises(RuntimeError):
                self.lib.run("archive", {"plan_id": plan["plan_id"]}, human_approved=True)
        target = self.lib.vault / plan["target"]
        target.write_text("human edit after write")
        status = self.lib.run("status", {})
        self.assertTrue(status["warnings"])
        self.assertEqual(target.read_text(), "human edit after write")
        self.assertFalse((self.root / "state/commits" / f"{plan['plan_id']}.json").exists())

    def test_post_success_audit_failure_is_explicit_not_false_failure(self):
        from unittest.mock import patch
        plan = self.plan()
        with patch.object(self.lib, "_audit", side_effect=OSError("simulated audit storage failure")):
            result = self.lib.run("archive", {"plan_id": plan["plan_id"]}, human_approved=True)
        self.assertTrue(result["warnings"])
        self.assertEqual((self.lib.vault / plan["target"]).read_text(), plan["preview"])
        self.assert_error("already_committed", "inspect-plan", {"plan_id": plan["plan_id"]})

    def test_extractor_output_is_stream_capped(self):
        from literature_workbench.core import bounded_process
        with self.assertRaises(WorkbenchError) as cm:
            bounded_process([sys.executable, "-c", "import sys; sys.stdout.buffer.write(b'x'*1000000)"], maximum=4096, timeout=5)
        self.assertEqual(cm.exception.code, "too_large")

    def test_extractor_timeout_kills_child(self):
        from literature_workbench.core import bounded_process
        with self.assertRaises(WorkbenchError) as cm:
            bounded_process([sys.executable, "-c", "import time; time.sleep(10)"], maximum=4096, timeout=0.1)
        self.assertEqual(cm.exception.code, "pdf_extraction_failed")

    def test_fifo_read_never_blocks(self):
        relative = f"{ASSETS}/pipe.txt"
        os.mkfifo(self.lib.vault / relative)
        self.assert_error("unsafe_path", "read", {"path": relative})

    def test_synced_control_character_title_cannot_enter_preview(self):
        pid = self.candidate()
        path = self.lib.vault / CANDIDATES / f"{pid}.json"
        self.change_json(path, lambda value: value.update(title="bad\x1b[2Jtitle"))
        self.assert_error("invalid_input", "prepare-archive", {"paper_id": pid})
        self.assertFalse(list((self.root / "state/plans").iterdir()))

    def test_structural_figure_caption_punctuation_is_supported(self):
        pid, ref, request = self.fulltext()
        (self.lib.vault / ref).write_text("Figure 1. Fictional evidence only.")
        request["claims"][0]["locator"] = "Figure 1"
        result = self.lib.run("save-reading", request)
        self.assertEqual(result["source_level"], "full_text")

    def test_reaching_pdf_page_limit_is_not_mislabeled_full_text(self):
        from unittest.mock import patch
        pid = self.candidate()
        relative = f"{ASSETS}/fictional.pdf"
        (self.lib.vault / relative).write_bytes(two_page_pdf())
        with patch("literature_workbench.core.shutil.which", return_value="/trusted/extractor"), patch("literature_workbench.core.bounded_process", return_value=b"fictional\f" * 500):
            self.assert_error("source_too_long", "read", {"path": relative})


class ReadOnlyTest(unittest.TestCase):
    setUp = LibraryTest.setUp
    candidate = LibraryTest.candidate
    plan = LibraryTest.plan
    assert_error = LibraryTest.assert_error

    def snapshot(self):
        return {str(path.relative_to(self.root)): (path.stat().st_mtime_ns, path.stat().st_mode, path.read_bytes())
                for path in self.root.rglob("*") if path.is_file()}

    def test_safe_queries_do_not_write_any_files(self):
        pid = self.candidate()
        ref = f"{ASSETS}/fictional.txt"
        (self.lib.vault / ref).write_text("Fictional source text.")
        before = self.snapshot()
        for action, data in [("status", {}), ("list", {}), ("read", {"paper_id": pid}), ("read", {"path": ref})]:
            result = self.lib.run(action, data, readonly=True)
            self.assertTrue(result["read_only"])
        self.assertEqual(self.snapshot(), before)

    def test_all_mutations_denied_even_with_approval(self):
        plan = self.plan()
        before = self.snapshot()
        for action in ["init", "save-candidate", "save-reading", "save-digest", "prepare-archive", "archive"]:
            self.assert_error("read_only", action, {"plan_id": plan["plan_id"]}, readonly=True, human_approved=True)
        self.assertEqual(self.snapshot(), before)

    def test_missing_lock_is_not_created_in_readonly_mode(self):
        lock = self.root / "state/writer.lock"
        self.assertEqual(lock.resolve(), self.root / "state/writer.lock")
        lock.unlink()
        before = self.snapshot()
        self.assert_error("not_initialized", "status", {}, readonly=True)
        self.assertFalse(lock.exists())
        self.assertEqual(self.snapshot(), before)

    def test_pdf_query_cannot_create_snapshot_in_readonly_mode(self):
        relative = f"{ASSETS}/fictional.pdf"
        (self.lib.vault / relative).write_bytes(two_page_pdf())
        before = self.snapshot()
        self.assert_error("read_only", "read", {"path": relative}, readonly=True)
        self.assertEqual(self.snapshot(), before)

    def test_receipt_recovery_is_deferred_until_writable_operation(self):
        from unittest.mock import patch
        plan = self.plan()
        original = self.lib._write_json
        def fail_receipt(path, value, private=False):
            if path.parent.name == "commits":
                raise OSError("simulated receipt failure")
            return original(path, value, private=private)
        with patch.object(self.lib, "_write_json", side_effect=fail_receipt):
            self.lib.run("archive", {"plan_id": plan["plan_id"]}, human_approved=True)
        before = self.snapshot()
        self.lib.run("status", {}, readonly=True)
        self.assertEqual(self.snapshot(), before)
        self.assertEqual(self.lib.run("status", {})["recovered_receipts"], 1)

    def test_readonly_status_on_absent_root_has_no_side_effects(self):
        root = Path(self.temp.name) / "readonly-absent"
        result = Library(root).run("status", {}, readonly=True)
        self.assertFalse(result["initialized"])
        self.assertTrue(result["read_only"])
        self.assertFalse(root.exists())


class CliTest(unittest.TestCase):
    def invoke(self, root, action, data, *extra):
        return subprocess.run([sys.executable, str(BASE / "bin/literature.py"), "--root", str(root), action, *extra],
                              input=data, text=True, capture_output=True, start_new_session=True, timeout=10)

    def test_cli_json_protocol_and_no_unattended_approval(self):
        with tempfile.TemporaryDirectory(prefix="literature-cli-test-") as temp:
            root = Path(temp) / "wb"
            for action, data in [("init", "{}"), ("status", "{}"), ("save-candidate", json.dumps(CANDIDATE))]:
                result = self.invoke(root, action, data)
                self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            pid = json.loads(result.stdout)["data"]["paper_id"]
            result = self.invoke(root, "prepare-archive", json.dumps({"paper_id": pid}))
            plan = json.loads(result.stdout)["data"]
            result = self.invoke(root, "archive", json.dumps({"plan_id": plan["plan_id"]}))
            self.assertEqual(result.returncode, 2)
            self.assertEqual(json.loads(result.stdout)["error"]["code"], "approval_required")
            self.assertFalse((root / "vault" / plan["target"]).exists())

    def test_invalid_json_and_unknown_fields_return_nonzero(self):
        with tempfile.TemporaryDirectory(prefix="literature-cli-test-") as temp:
            for value in ["{bad", "[]", '{"unknown":true}']:
                result = self.invoke(temp, "init", value)
                self.assertEqual(result.returncode, 2)
                self.assertFalse(json.loads(result.stdout)["ok"])

    def test_private_readonly_channel_is_enforced_by_cli(self):
        with tempfile.TemporaryDirectory(prefix="literature-readonly-cli-test-") as temp:
            root = Path(temp) / "wb"
            result = self.invoke(root, "init", "{}")
            self.assertEqual(result.returncode, 0)
            result = self.invoke(root, "status", "{}", "--read-only")
            self.assertEqual(result.returncode, 0, result.stdout)
            self.assertTrue(json.loads(result.stdout)["data"]["read_only"])
            result = self.invoke(root, "save-candidate", json.dumps(CANDIDATE), "--read-only")
            self.assertEqual(result.returncode, 2)
            self.assertEqual(json.loads(result.stdout)["error"]["code"], "read_only")
            result = self.invoke(root, "archive", '{"plan_id":"plan-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}', "--read-only", "--host-approved")
            self.assertEqual(result.returncode, 2)
            self.assertEqual(json.loads(result.stdout)["error"]["code"], "read_only")

    @unittest.skipUnless(os.name == "posix", "interactive host requires POSIX")
    def test_tty_confirmation_rejects_then_accepts_exact_plan_id(self):
        import pty
        import select
        import signal
        import time
        with tempfile.TemporaryDirectory(prefix="literature-tty-test-") as temp:
            library = Library(temp)
            library.run("init", {})
            pid = library.run("save-candidate", CANDIDATE)["paper_id"]
            plan = library.run("prepare-archive", {"paper_id": pid})

            def terminal_archive(answer):
                json_read, json_write = os.pipe()
                child, terminal = pty.fork()
                if child == 0:
                    os.close(json_write)
                    os.dup2(json_read, 0)
                    os.close(json_read)
                    os.execv(sys.executable, [sys.executable, str(BASE / "bin/literature.py"), "--root", temp, "archive"])
                os.close(json_read)
                os.write(json_write, json.dumps({"plan_id": plan["plan_id"]}).encode())
                os.close(json_write)
                output, sent, status = bytearray(), False, None
                deadline = time.monotonic() + 10
                try:
                    while time.monotonic() < deadline:
                        ready, _, _ = select.select([terminal], [], [], 0.2)
                        if ready:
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
                        ended, result = os.waitpid(child, os.WNOHANG)
                        if ended:
                            status = result
                            # Drain remaining terminal output until EOF.
                            while select.select([terminal], [], [], 0)[0]:
                                try:
                                    chunk = os.read(terminal, 65536)
                                except OSError:
                                    break
                                if not chunk:
                                    break
                                output.extend(chunk)
                            break
                    self.assertTrue(sent, output.decode(errors="replace"))
                    # PTY EOF may be visible just before waitpid reports exit.
                    # Reap within the original deadline, not a single racy poll.
                    while status is None and time.monotonic() < deadline:
                        ended, result = os.waitpid(child, os.WNOHANG)
                        if ended:
                            status = result
                        else:
                            time.sleep(0.01)
                    self.assertIsNotNone(status, "CLI did not finish after terminal confirmation")
                    return os.waitstatus_to_exitcode(status), output.decode()
                finally:
                    if status is None:
                        try:
                            os.kill(child, signal.SIGKILL)
                        except ProcessLookupError:
                            pass
                        os.waitpid(child, 0)
                    os.close(terminal)

            exit_code, preview = terminal_archive("cancel")
            self.assertEqual(exit_code, 2)
            self.assertIn(plan["content_sha256"], preview)
            self.assertNotIn("\x1b", preview)
            self.assertFalse((library.vault / plan["target"]).exists())
            exit_code, preview = terminal_archive(plan["plan_id"])
            self.assertEqual(exit_code, 0, preview)
            self.assertEqual((library.vault / plan["target"]).read_text(), plan["preview"])


if __name__ == "__main__":
    unittest.main()
