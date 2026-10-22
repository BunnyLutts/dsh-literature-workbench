"""Offline fixtures only: cross-project identity and permission regressions."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

BASE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BASE))
from literature_workbench.core import Library, WorkbenchError
from literature_workbench.projects import PROJECTS, LINKS

PROJECT = {"project_id": "fictional-engine", "name": "Fictional test project",
           "research_question": "Which retrieval approach fits this fictional project?",
           "keywords": ["retrieval"], "exclusions": ["not scientific evidence"]}
PAPER = {"title": "FICTIONAL project test, not a real paper", "authors": ["Test Author"],
         "doi": "10.1234/fictional-project-fixture", "abstract": "Fictional text only. No scientific evidence."}


class ProjectTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="literature-project-test-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / "library"
        self.lib = Library(self.root)
        self.lib.run("init", {})

    def project(self, **changes):
        return self.lib.run("save-project", {**PROJECT, **changes})

    def paper(self, **changes):
        return self.lib.run("save-candidate", {**PAPER, **changes})["paper_id"]

    def link(self, paper_id, **changes):
        return self.lib.run("link-project", {"project_id": PROJECT["project_id"], "paper_id": paper_id,
                                            "relevance_reason": "Fictional project relevance only.", **changes})

    def assert_error(self, code, action, data, **options):
        with self.assertRaises(WorkbenchError) as error:
            self.lib.run(action, data, **options)
        self.assertEqual(error.exception.code, code)

    def snapshot(self):
        return {str(path.relative_to(self.root)): (path.stat().st_mtime_ns, path.read_bytes())
                for path in self.root.rglob("*") if path.is_file()}

    def test_old_empty_library_needs_no_migration_or_read_side_effects(self):
        before = self.snapshot()
        self.assertEqual(self.lib.run("list-projects", {}, readonly=True)["total"], 0)
        self.assertEqual(self.lib.run("status", {}, readonly=True)["project_count"], 0)
        self.assertEqual(self.snapshot(), before)
        self.assertFalse((self.lib.vault / PROJECTS).exists())
        self.assertFalse((self.lib.vault / LINKS).exists())

    def test_project_save_is_idempotent_without_rewriting_version(self):
        first = self.project()
        path = self.lib.vault / first["path"]
        original = (path.stat().st_mtime_ns, path.read_bytes())
        repeated = self.project()
        self.assertTrue(repeated["duplicate"])
        self.assertEqual(first["revision_id"], repeated["revision_id"])
        self.assertEqual((path.stat().st_mtime_ns, path.read_bytes()), original)

    def test_changed_description_adds_revision_and_never_rewrites_old(self):
        first = self.project()
        original = (self.lib.vault / first["path"]).read_bytes()
        second = self.project(research_question="A different fictional research question.")
        self.assertNotEqual(first["revision_id"], second["revision_id"])
        view = self.lib.run("read", {"project_id": PROJECT["project_id"]})
        self.assertEqual(view["project"]["revision_id"], second["revision_id"])
        self.assertEqual(view["revision_total"], 2)
        self.assertEqual((self.lib.vault / first["path"]).read_bytes(), original)
        self.project()  # Replayed old request must not roll current project backwards.
        self.assertEqual(self.lib.run("read", {"project_id": PROJECT["project_id"]})["project"]["revision_id"], second["revision_id"])

    def test_one_canonical_paper_has_two_independent_project_memberships(self):
        self.project()
        self.project(project_id="fictional-other", name="Fictional second project")
        pid = self.paper(relevance_reason="Original generic discovery reason.")
        path = self.lib.vault / f"Literature/10-raw/candidates/{pid}.json"
        original = path.read_bytes()
        first = self.link(pid)
        first_bytes = (self.lib.vault / first["path"]).read_bytes()
        duplicate = self.lib.run("save-candidate", {**PAPER, "relevance_reason": "Different project must not replace it."})
        self.assertEqual(duplicate["paper_id"], pid)
        self.assertTrue(duplicate["duplicate"])
        self.link(pid, project_id="fictional-other", relevance_reason="Second project baseline only.", relation="baseline")
        self.assertEqual(self.lib.run("status", {})["candidate_count"], 1)
        self.assertEqual(self.lib.run("status", {})["project_link_count"], 2)
        self.assertEqual(path.read_bytes(), original)
        self.assertEqual((self.lib.vault / first["path"]).read_bytes(), first_bytes)
        for project_id in [PROJECT["project_id"], "fictional-other"]:
            self.assertEqual(self.lib.run("list", {"project_id": project_id})["papers"][0]["paper_id"], pid)

    def test_link_repetition_is_idempotent_but_new_reason_is_append_only(self):
        self.project()
        pid = self.paper()
        first = self.link(pid)
        original = (self.lib.vault / first["path"]).read_bytes()
        self.assertTrue(self.link(pid)["duplicate"])
        second = self.link(pid, relevance_reason="New explicitly recorded reason.")
        self.assertNotEqual(first["link_id"], second["link_id"])
        self.assertEqual((self.lib.vault / first["path"]).read_bytes(), original)
        status = self.lib.run("status", {})
        self.assertEqual(status["project_link_count"], 1)
        self.assertEqual(status["project_link_revision_count"], 2)

    def test_links_pin_description_revision_at_time_of_association(self):
        first = self.project()
        pid = self.paper()
        old = self.link(pid)
        second = self.project(description="New constraints for the same fictional project.")
        new = self.link(pid)
        self.assertEqual(old["project_revision_id"], first["revision_id"])
        self.assertEqual(new["project_revision_id"], second["revision_id"])
        self.assertNotEqual(old["link_id"], new["link_id"])

    def test_project_queries_filter_and_search_reasons(self):
        self.project()
        self.project(project_id="fictional-empty")
        pid = self.paper()
        self.link(pid, relevance_reason="Unique project-specific latency constraint.")
        self.assertEqual(self.lib.run("list", {"project_id": "fictional-empty"})["total"], 0)
        self.assertEqual(self.lib.run("list", {"project_id": PROJECT["project_id"], "query": "latency"})["total"], 1)
        self.assertEqual(self.lib.run("list-projects", {"query": "retrieval", "limit": 1})["total"], 2)
        self.assertTrue(self.lib.run("list-projects", {"limit": 1})["truncated"])
        self.assert_error("not_found", "list", {"project_id": "unknown-project"})

    def test_read_selectors_and_pagination_remain_unambiguous(self):
        self.project()
        pid = self.paper()
        for data in [{"paper_id": pid, "project_id": PROJECT["project_id"]},
                     {"path": "Literature/x.md", "project_id": PROJECT["project_id"]},
                     {"project_id": PROJECT["project_id"], "offset": 0}, {}]:
            self.assert_error("invalid_input", "read", data)

    def test_reading_and_digest_bind_project_revision_without_implicit_membership(self):
        first = self.project()
        pid = self.paper()
        request = {"paper_id": pid, "source_level": "abstract_only", "summary": "Fictional lightweight reading.",
                   "project_id": PROJECT["project_id"]}
        reading = self.lib.run("save-reading", request)
        digest = self.lib.run("save-digest", {"title": "Fictional project search", "body": "Query/sources/time window are test-only.",
                                              "paper_ids": [pid], "project_id": PROJECT["project_id"]})
        content = (self.lib.vault / digest["path"]).read_text()
        self.assertIn(first["revision_id"], content)
        self.assertIn(PROJECT["project_id"], content)
        second = self.project(description="Updated scope.")
        changed = self.lib.run("save-reading", request)
        self.assertNotEqual(reading["reading_id"], changed["reading_id"])
        records = self.lib.run("read", {"paper_id": pid})["readings"]
        self.assertEqual({r["project_revision_id"] for r in records}, {first["revision_id"], second["revision_id"]})
        self.assertEqual(self.lib.run("list", {"project_id": PROJECT["project_id"]})["total"], 0)

    def test_cross_project_readings_require_explicit_archive_choice(self):
        self.project()
        self.project(project_id="fictional-other")
        pid = self.paper()
        chosen = None
        for project_id in [PROJECT["project_id"], "fictional-other"]:
            value = self.lib.run("save-reading", {"paper_id": pid, "source_level": "abstract_only", "summary": "Project-scoped fixture.",
                                                   "project_id": project_id})
            if project_id == PROJECT["project_id"]:
                chosen = value["reading_id"]
        self.assert_error("ambiguous_reading", "prepare-archive", {"paper_id": pid})
        result = self.lib.run("prepare-archive", {"paper_id": pid, "reading_id": chosen})
        self.assertIn(f'reading_project_id: "{PROJECT["project_id"]}"', result["preview"])

    def test_project_filter_searches_only_its_own_reasons_but_reports_all_memberships(self):
        self.project()
        self.project(project_id="fictional-other")
        pid = self.paper()
        self.link(pid)
        self.link(pid, project_id="fictional-other", relevance_reason="exclusive-second-project-token")
        self.assertEqual(self.lib.run("list", {"project_id": PROJECT["project_id"], "query": "exclusive-second-project-token"})["total"], 0)
        result = self.lib.run("list", {"project_id": "fictional-other", "query": "exclusive-second-project-token"})
        self.assertEqual(result["total"], 1)
        self.assertEqual(set(result["papers"][0]["project_ids"]), {PROJECT["project_id"], "fictional-other"})
        self.assertEqual(result["papers"][0]["project_total"], 2)

    def test_project_reading_archive_snapshot_explains_its_scope(self):
        project = self.project()
        pid = self.paper()
        reading = self.lib.run("save-reading", {"paper_id": pid, "source_level": "abstract_only", "summary": "Fixture only.",
                                                 "project_id": PROJECT["project_id"]})
        plan = self.lib.run("prepare-archive", {"paper_id": pid, "reading_id": reading["reading_id"]})
        self.assertIn("reading_project_id:", plan["preview"])
        self.assertIn(project["revision_id"], plan["preview"])
        self.project(description="Later project description must not change approved paper snapshot.")
        result = self.lib.run("archive", {"plan_id": plan["plan_id"]}, human_approved=True)
        self.assertEqual((self.lib.vault / plan["target"]).read_text(), plan["preview"])

    def test_readonly_projects_queries_have_zero_file_writes(self):
        self.project()
        pid = self.paper()
        self.link(pid)
        before = self.snapshot()
        for action, data in [("list-projects", {}), ("read", {"project_id": PROJECT["project_id"]}),
                             ("list", {"project_id": PROJECT["project_id"]}), ("read", {"paper_id": pid})]:
            self.assertTrue(self.lib.run(action, data, readonly=True)["read_only"])
        self.assertEqual(self.snapshot(), before)
        self.assert_error("read_only", "save-project", PROJECT, readonly=True, human_approved=True)
        self.assert_error("read_only", "link-project", {}, readonly=True, human_approved=True)
        self.assertEqual(self.snapshot(), before)

    def test_new_writers_observe_sync_conflict_stop(self):
        self.project()
        pid = self.paper()
        (self.lib.vault / "Literature/10-raw").mkdir(parents=True, exist_ok=True)
        (self.lib.vault / "Literature/10-raw/fixture.sync-conflict-20261022.json").write_text("test only")
        self.assert_error("sync_conflict", "save-project", PROJECT)
        self.assert_error("sync_conflict", "link-project", {"project_id": PROJECT["project_id"], "paper_id": pid,
                                                            "relevance_reason": "test"})

    def test_project_identity_and_sensitive_or_unknown_fields_are_rejected(self):
        for project_id in ["../escape", "A", "/root", "_hidden", "x/y", "项目", "x" * 65, "x\x1b[2J"]:
            self.assert_error("invalid_input", "save-project", {**PROJECT, "project_id": project_id})
        for key in ["context_files", "project_root", "cwd", "approved"]:
            self.assert_error("invalid_input", "save-project", {**PROJECT, key: "not persisted"})
        self.assertEqual(self.lib.run("list-projects", {})["total"], 0)

    def test_missing_reference_cannot_create_orphan_membership_or_draft(self):
        pid = self.paper()
        self.assert_error("not_found", "link-project", {"project_id": "missing", "paper_id": pid, "relevance_reason": "test"})
        self.project()
        self.assert_error("not_found", "link-project", {"project_id": PROJECT["project_id"], "paper_id": "p-" + "a" * 20,
                                                       "relevance_reason": "test"})
        self.assert_error("not_found", "save-digest", {"title": "test", "body": "test", "project_id": "missing"})
        self.assertEqual(self.lib.run("status", {})["project_link_revision_count"], 0)

    def test_symlink_project_store_cannot_redirect_write(self):
        foreign = Path(self.temp.name) / "foreign"
        foreign.mkdir()
        (self.lib.vault / PROJECTS).symlink_to(foreign, target_is_directory=True)
        self.assert_error("unsafe_path", "save-project", PROJECT)
        self.assertEqual(list(foreign.iterdir()), [])

    def test_tampered_project_or_link_is_not_silently_accepted(self):
        project = self.project()
        pid = self.paper()
        link = self.link(pid)
        path = self.lib.vault / link["path"]
        value = json.loads(path.read_text())
        value["relevance_reason"] = "Changed without matching content identity."
        path.write_text(json.dumps(value))
        self.assert_error("invalid_record", "read", {"project_id": PROJECT["project_id"]})
        path = self.lib.vault / project["path"]
        value = json.loads(path.read_text())
        value["research_question"] = "Tampered question."
        path.write_text(json.dumps(value))
        self.assert_error("invalid_record", "list-projects", {})

    def test_project_read_reports_bounded_link_history(self):
        self.project()
        pid = self.paper()
        for index in range(101):
            self.link(pid, relevance_reason=f"Fictional distinct observation {index}.")
        result = self.lib.run("read", {"project_id": PROJECT["project_id"]})
        self.assertEqual(len(result["project_links"]), 100)
        self.assertEqual(result["link_total"], 101)
        self.assertTrue(result["links_truncated"])
        self.assertEqual(result["paper_ids"], [pid])

    def test_two_current_directories_share_explicit_library_not_cwd_identity(self):
        directories = [Path(self.temp.name) / "workspace-a", Path(self.temp.name) / "workspace-b"]
        def call(cwd, action, data, *options):
            result = subprocess.run([sys.executable, str(BASE / "bin/literature.py"), "--root", str(self.root), action, *options],
                                    cwd=cwd, input=json.dumps(data), text=True, capture_output=True, timeout=10)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            return json.loads(result.stdout)["data"]
        for directory in directories:
            directory.mkdir()
        self.project()
        pid = call(directories[0], "save-candidate", PAPER)["paper_id"]
        duplicate = call(directories[1], "save-candidate", PAPER)
        self.assertEqual(duplicate["paper_id"], pid)
        self.assertTrue(duplicate["duplicate"])
        call(directories[1], "link-project", {"project_id": PROJECT["project_id"], "paper_id": pid,
                                               "relevance_reason": "Explicit project, not workspace basename."})
        before = self.snapshot()
        self.assertEqual(call(directories[0], "list-projects", {}, "--read-only")["total"], 1)
        self.assertEqual(self.snapshot(), before)
        self.assertEqual(self.lib.run("status", {})["candidate_count"], 1)
