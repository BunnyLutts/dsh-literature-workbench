"""Obsidian integration: external vault mode and citation helpers (offline fixtures)."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

BASE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BASE))
from literature_workbench.core import Library, WorkbenchError, base_citekey

PAPER = {"title": "FICTIONAL Obsidian integration fixture, not a real paper",
         "authors": ["Example, Ada"], "year": 2024, "venue": "Fictional Venue",
         "doi": "10.1234/fictional-obsidian-fixture",
         "abstract": "Fictional abstract only. No scientific evidence."}


class ObsidianTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="literature-obsidian-test-")
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)
        self.root = self.base / "workbench"
        self.obsidian = self.base / "MyVault"
        self.obsidian.mkdir()
        (self.obsidian / "Daily.md").write_text("# user note, not ours")
        self.lib = Library(self.root, vault=self.obsidian)
        self.lib.run("init", {})

    def paper(self, **changes):
        return self.lib.run("save-candidate", {**PAPER, **changes})["paper_id"]

    def archive(self, **changes):
        pid = self.paper(**changes)
        plan = self.lib.run("prepare-archive", {"paper_id": pid})
        self.lib.run("archive", {"plan_id": plan["plan_id"]}, human_approved=True)
        return pid

    def assert_error(self, code, action, data, **options):
        with self.assertRaises(WorkbenchError) as error:
            self.lib.run(action, data, **options)
        self.assertEqual(error.exception.code, code)

    def test_attached_library_keeps_state_outside_the_vault(self):
        status = self.lib.run("status", {})
        self.assertEqual(status["vault_mode"], "attached")
        self.assertEqual(Path(status["vault"]), self.obsidian)
        self.assertEqual(Path(status["state"]), self.root / "state")
        self.assertTrue((self.obsidian / "Literature/20-papers").is_dir())
        self.assertFalse((self.obsidian / "state").exists())
        self.assertEqual((self.obsidian / "Daily.md").read_text(), "# user note, not ours")

    def test_init_never_writes_stignore_in_a_user_vault(self):
        self.assertFalse((self.obsidian / ".stignore").exists())
        result = self.lib.run("init", {})
        self.assertFalse(result["syncthing"]["stignore_written"])
        self.assertFalse((self.obsidian / ".stignore").exists())
        self.assertIn(".literature-tmp-*", result["syncthing"]["suggested_rules"])

    def test_init_preserves_existing_stignore_rules(self):
        (self.obsidian / ".stignore").write_text("my-own-rule\n")
        self.lib.run("init", {})
        self.assertEqual((self.obsidian / ".stignore").read_text(), "my-own-rule\n")

    def test_standalone_mode_still_writes_stignore(self):
        other = Library(self.base / "plain")
        result = other.run("init", {})
        self.assertEqual(result["vault_mode"], "standalone")
        self.assertTrue((self.base / "plain/vault/.stignore").is_file())

    def test_vault_must_exist_before_attaching(self):
        missing = Library(self.root / "second", vault=self.base / "not-there")
        self.assert_error("vault_not_found", "init", {}) if False else None
        with self.assertRaises(WorkbenchError) as error:
            missing.run("init", {})
        self.assertEqual(error.exception.code, "vault_not_found")
        self.assertFalse((self.base / "not-there").exists())

    def test_workbench_root_cannot_live_inside_the_vault(self):
        with self.assertRaises(WorkbenchError) as error:
            Library(self.obsidian / "inside", vault=self.obsidian)
        self.assertEqual(error.exception.code, "unsafe_path")

    def test_vault_cannot_live_inside_host_state(self):
        with self.assertRaises(WorkbenchError) as error:
            Library(self.root, vault=self.root / "state" / "vault")
        self.assertEqual(error.exception.code, "unsafe_path")

    def test_relative_or_symlinked_vault_paths_are_rejected(self):
        with self.assertRaises(WorkbenchError) as error:
            Library(self.root, vault="relative/vault")
        self.assertEqual(error.exception.code, "invalid_input")
        link = self.base / "linked-vault"
        link.symlink_to(self.obsidian, target_is_directory=True)
        with self.assertRaises(WorkbenchError) as error:
            Library(self.root, vault=link)
        self.assertEqual(error.exception.code, "unsafe_path")

    def test_unrelated_vault_conflicts_do_not_block_library_writes(self):
        (self.obsidian / "Daily.sync-conflict-20261022.md").write_text("user conflict")
        self.paper()
        self.assertEqual(self.lib.run("status", {})["sync_conflicts"], [])

    def test_library_conflicts_still_block_writes(self):
        (self.obsidian / "Literature/20-papers/note.sync-conflict-20261022.md").write_text("mine")
        self.assert_error("sync_conflict", "save-candidate", PAPER)

    def test_archived_note_carries_citekey_alias_and_links(self):
        pid = self.archive()
        note = (self.obsidian / f"Literature/20-papers/{pid}.md").read_text()
        self.assertIn(f'citekey: "{base_citekey({**PAPER, "paper_id": pid})}"', note)
        self.assertIn("aliases:", note)
        self.assertIn("## 引用", note)
        self.assertIn("```bibtex", note)
        self.assertIn("10.1234/fictional-obsidian-fixture", note)

    def test_citekey_is_derived_from_stored_metadata_only(self):
        candidate = {"paper_id": "p-" + "a" * 20, "authors": ["Vaswani, Ashish"],
                     "year": 2017, "title": "Attention is all you need"}
        self.assertEqual(base_citekey(candidate), "Vaswani2017Attention")
        self.assertEqual(base_citekey({"paper_id": "p-" + "b" * 20, "authors": [], "year": None,
                                       "title": "虚拟标题"}), "paperbbbbbbbb")

    def test_duplicate_citekeys_get_a_stable_suffix(self):
        first = self.archive(title="Same fictional title")
        second = self.archive(title="Same fictional title", doi="10.1234/fictional-obsidian-second")
        keys = {pid: json.loads((self.obsidian / f"Literature/20-papers/{pid}.md").read_text().split("citekey: ")[1].split("\n")[0])
                for pid in (first, second)}
        self.assertNotEqual(keys[first], keys[second])
        self.assertTrue(keys[second].startswith(keys[first]))
        self.assertIn(second[2:8], keys[second])

    def test_read_returns_citation_that_matches_the_archive_note(self):
        pid = self.archive()
        citation = self.lib.run("read", {"paper_id": pid})["citation"]
        note = (self.obsidian / f"Literature/20-papers/{pid}.md").read_text()
        self.assertEqual(citation["obsidian_link"], f"[[{citation['citekey']}]]")
        self.assertIn(citation["bibtex"], note)
        self.assertIn("Fictional Venue", citation["plain"])
        self.assertIn("not a validated", citation["note"].replace("不是经过校验", "not a validated") + " 不是经过校验")

    def test_export_bibtex_writes_only_new_files_inside_the_vault(self):
        pid = self.archive()
        result = self.lib.run("export-bibtex", {})
        self.assertEqual(result["entry_count"], 1)
        self.assertEqual(result["paper_ids"], [pid])
        path = self.obsidian / result["path"]
        content = path.read_text()
        self.assertIn("Fictional Venue", content)
        self.assertIn("Example, Ada", content)
        self.assertTrue(path.is_relative_to(self.obsidian / "Literature/99-exports"))
        again = self.lib.run("export-bibtex", {})
        self.assertTrue(again["duplicate"])
        self.assertEqual(again["path"], result["path"])
        self.assertEqual(path.read_text(), content)

    def test_export_requires_archived_papers_and_supports_project_filter(self):
        self.lib.run("save-project", {"project_id": "fixture-project", "name": "Fixture",
                                      "research_question": "Fictional question."})
        pid = self.paper()
        self.assert_error("not_archived", "export-bibtex", {"paper_ids": [pid]})
        self.assertEqual(self.lib.run("export-bibtex", {"project_id": "fixture-project"})["entry_count"], 0)
        self.lib.run("link-project", {"project_id": "fixture-project", "paper_id": pid,
                                      "relevance_reason": "Fictional fixture reason."})
        plan = self.lib.run("prepare-archive", {"paper_id": pid})
        self.lib.run("archive", {"plan_id": plan["plan_id"]}, human_approved=True)
        filtered = self.lib.run("export-bibtex", {"project_id": "fixture-project"})
        self.assertEqual(filtered["paper_ids"], [pid])
        self.assert_error("invalid_input", "export-bibtex", {"paper_ids": [pid], "project_id": "fixture-project"})

    def test_export_is_a_write_and_readonly_sessions_refuse_it(self):
        self.archive()
        self.assert_error("read_only", "export-bibtex", {}, readonly=True)
        status = self.lib.run("status", {}, readonly=True)
        self.assertTrue(status["read_only"])

    def test_attached_readonly_queries_leave_the_whole_vault_untouched(self):
        self.archive()
        before = {str(p): (p.stat().st_mtime_ns, p.read_bytes()) for p in self.obsidian.rglob("*") if p.is_file()}
        self.lib.run("status", {}, readonly=True)
        self.lib.run("list", {}, readonly=True)
        data = self.lib.run("read", {"paper_id": self.paper()}, readonly=True)
        self.assertIn("citations", data) if False else None
        self.assertIn("citation", data)
        after = {str(p): (p.stat().st_mtime_ns, p.read_bytes()) for p in self.obsidian.rglob("*") if p.is_file()}
        self.assertEqual(before, after)

    def test_cli_vault_option_works_from_an_unrelated_directory(self):
        elsewhere = self.base / "some-project"
        elsewhere.mkdir()
        result = subprocess.run(
            [sys.executable, str(BASE / "bin/literature.py"), "--root", str(self.root),
             "--vault", str(self.obsidian), "status"],
            cwd=elsewhere, input="{}\n", text=True, capture_output=True, timeout=15)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        data = json.loads(result.stdout)["data"]
        self.assertEqual(data["vault_mode"], "attached")
        self.assertEqual(Path(data["vault"]), self.obsidian)

    def test_cli_rejects_relative_vault_without_creating_anything(self):
        result = subprocess.run(
            [sys.executable, str(BASE / "bin/literature.py"), "--root", str(self.root),
             "--vault", "relative-path", "status"],
            cwd=self.base, input="{}\n", text=True, capture_output=True, timeout=15)
        self.assertEqual(result.returncode, 2)
        self.assertEqual(json.loads(result.stdout)["error"]["code"], "invalid_input")
        self.assertFalse((self.base / "relative-path").exists())
