"""Host-local settings file: plugin-driven configuration and initialization (offline)."""
import json
import os
from pathlib import Path
import stat
import sys
import unittest.mock
import tempfile
import unittest

BASE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BASE))
from literature_workbench.core import Library, WorkbenchError

PAPER = {"title": "FICTIONAL settings fixture, not a real paper",
         "authors": ["Example, Ada"], "year": 2024,
         "doi": "10.1234/fictional-settings-fixture", "abstract": "Fictional only."}


class SettingsTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="literature-settings-test-")
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)
        self.root = self.base / "workbench"
        self.vault = self.base / "MyVault"
        self.vault.mkdir()
        (self.vault / "Daily.md").write_text("# user note\n")
        self.lib = Library(self.root)

    def assert_error(self, code, action, data, **options):
        with self.assertRaises(WorkbenchError) as error:
            self.lib.run(action, data, **options)
        self.assertEqual(error.exception.code, code)

    def test_save_settings_then_plain_library_uses_the_vault(self):
        result = self.lib.run("save-settings", {"vault": str(self.vault)})
        self.assertTrue(result["saved"])
        self.assertTrue(result["changed"])
        self.assertEqual(result["vault_mode"], "attached")
        settings = self.root / "settings.json"
        self.assertEqual(json.loads(settings.read_text()), {"version": 1, "vault": str(self.vault)})
        self.assertEqual(stat.S_IMODE(settings.stat().st_mode), 0o600)
        self.assertFalse((self.vault / ".stignore").exists())
        fresh = Library(self.root)
        self.assertTrue(fresh.attached)
        self.assertEqual(fresh.vault, self.vault)
        fresh.run("init", {})
        self.assertTrue((self.vault / "Literature/20-papers").is_dir())
        self.assertFalse((self.vault / "state").exists())

    def test_explicit_argument_still_overrides_saved_settings(self):
        self.lib.run("save-settings", {"vault": str(self.vault)})
        other = self.base / "OtherVault"
        other.mkdir()
        self.assertEqual(Library(self.root, vault=other).vault, other)
        self.assertEqual(Library(self.root).vault, self.vault)

    def test_settings_can_switch_back_to_standalone(self):
        self.lib.run("save-settings", {"vault": str(self.vault)})
        result = self.lib.run("save-settings", {"vault": None})
        self.assertFalse(result["changed"] is False)
        self.assertEqual(result["vault_mode"], "standalone")
        self.assertIsNone(result["vault"])
        self.assertEqual(result["previous_vault"], str(self.vault))
        library = Library(self.root)
        self.assertFalse(library.attached)
        self.assertEqual(library.vault, self.root / "vault")

    def test_settings_is_readable_before_initialization(self):
        self.lib.run("save-settings", {"vault": str(self.vault)})
        view = Library(self.root).run("settings", {})
        self.assertTrue(view["configured"])
        self.assertFalse(view["initialized"])
        self.assertEqual(view["vault"], str(self.vault))
        self.assertEqual(view["effective_vault"], str(self.vault))

    def test_unconfigured_library_reports_standalone_and_no_file(self):
        view = self.lib.run("settings", {})
        self.assertFalse(view["configured"])
        self.assertEqual(view["vault_mode"], "standalone")
        self.assertEqual(view["effective_vault"], str(self.root / "vault"))
        self.assertFalse((self.root / "settings.json").exists())

    def test_invalid_or_unsafe_vault_values_are_rejected_without_writing(self):
        for value, code in [("relative/vault", "invalid_input"), ("", "invalid_input"),
                            (str(self.base / "missing"), "vault_not_found")]:
            self.assert_error(code, "save-settings", {"vault": value})
        self.assertFalse((self.root / "settings.json").exists())
        self.assert_error("unsafe_path", "save-settings", {"vault": str(self.root / "state" / "inner")})
        link = self.base / "linked-vault"
        link.symlink_to(self.vault, target_is_directory=True)
        self.assert_error("unsafe_path", "save-settings", {"vault": str(link)})
        for extra in ({"project_roots": {}}, {"root": "/tmp/x"}):
            self.assert_error("invalid_input", "save-settings", {"vault": str(self.vault), **extra})
        self.assertFalse((self.root / "settings.json").exists())

    def test_workbench_root_must_not_be_inside_the_configured_vault(self):
        nested_root = self.vault / "inside-workbench"
        library = Library(nested_root)
        with self.assertRaises(WorkbenchError) as error:
            library.run("save-settings", {"vault": str(self.vault)})
        self.assertEqual(error.exception.code, "unsafe_path")

    def test_symlinked_settings_file_is_refused(self):
        self.root.mkdir(parents=True, exist_ok=True)
        foreign = self.base / "foreign.json"
        foreign.write_text(json.dumps({"version": 1, "vault": None}))
        (self.root / "settings.json").symlink_to(foreign)
        self.assert_error("unsafe_path", "save-settings", {"vault": str(self.vault)})
        with self.assertRaises(WorkbenchError) as error:
            Library(self.root)
        self.assertEqual(error.exception.code, "unsafe_path")

    def test_corrupt_or_unknown_settings_fail_closed(self):
        self.root.mkdir(parents=True, exist_ok=True)
        path = self.root / "settings.json"
        for payload in ["not json", json.dumps({"version": 2, "vault": None}),
                        json.dumps({"version": 1, "vault": "relative"}),
                        json.dumps({"version": 1, "vault": None, "root": "/tmp/x"})]:
            path.write_text(payload)
            self.assert_error("invalid_record", "settings", {})

    def test_read_only_sessions_can_read_but_not_change_settings(self):
        self.lib.run("save-settings", {"vault": str(self.vault)})
        self.lib.run("init", {})
        before = (self.root / "settings.json").read_bytes()
        view = self.lib.run("settings", {}, readonly=True)
        self.assertTrue(view["read_only"])
        self.assertEqual(view["vault"], str(self.vault))
        self.assert_error("read_only", "save-settings", {"vault": None}, readonly=True)
        self.assertEqual((self.root / "settings.json").read_bytes(), before)

    def test_settings_change_is_audited_and_records_the_previous_value(self):
        self.lib.run("save-settings", {"vault": str(self.vault)})
        self.lib.run("init", {})
        second = self.base / "SecondVault"
        second.mkdir()
        result = self.lib.run("save-settings", {"vault": str(second)})
        self.assertEqual(result["previous_vault"], str(self.vault))
        self.assertTrue(result["changed"])
        self.assertEqual(Library(self.root).vault, second)
        self.assertTrue((self.root / "state").is_dir())

    def test_init_after_configured_vault_keeps_existing_notes_and_library_works(self):
        self.lib.run("save-settings", {"vault": str(self.vault)})
        self.lib.run("init", {})
        library = Library(self.root)
        pid = library.run("save-candidate", PAPER)["paper_id"]
        plan = library.run("prepare-archive", {"paper_id": pid})
        library.run("archive", {"plan_id": plan["plan_id"]}, human_approved=True)
        self.assertEqual((self.vault / "Daily.md").read_text(), "# user note\n")
        status = library.run("status", {})
        self.assertEqual(status["vault_mode"], "attached")
        self.assertEqual(status["archived_count"], 1)
        self.assertFalse((self.vault / ".stignore").exists())
        self.assertTrue(os.access(self.root / "settings.json", os.R_OK))


class DefaultRootTest(unittest.TestCase):
    """The data root must never default to the code checkout (public repo safety)."""

    def test_default_root_is_absolute_and_outside_the_checkout(self):
        from literature_workbench.core import default_root
        with unittest.mock.patch.dict(os.environ, {}, clear=False):
            for key in ("DSH_LITERATURE_ROOT", "XDG_DATA_HOME"):
                os.environ.pop(key, None)
            root = default_root()
        self.assertTrue(root.is_absolute())
        self.assertFalse(root.is_relative_to(BASE), f"default root leaked into the repo: {root}")
        self.assertIn("literature-workbench", root.name)

    def test_explicit_root_and_xdg_overrides_are_honoured(self):
        from literature_workbench.core import default_root
        with unittest.mock.patch.dict(os.environ, {"DSH_LITERATURE_ROOT": "~/custom-lib"}, clear=False):
            self.assertEqual(default_root(), Path.home() / "custom-lib")
        with unittest.mock.patch.dict(os.environ, {"DSH_LITERATURE_ROOT": "", "XDG_DATA_HOME": "/tmp/xdg-test"}, clear=False):
            self.assertEqual(default_root(), Path("/tmp/xdg-test/literature-workbench"))

    def test_cli_default_root_matches_the_library_default(self):
        import subprocess
        from literature_workbench.core import default_root
        env = {k: v for k, v in os.environ.items() if k not in {"DSH_LITERATURE_ROOT", "XDG_DATA_HOME"}}
        env["PYTHONDONTWRITEBYTECODE"] = "1"
        result = subprocess.run([sys.executable, str(BASE / "bin/literature.py"), "--read-only", "status"],
                                input="{}\n", text=True, capture_output=True, timeout=20, env=env)
        self.assertEqual(result.returncode, 0, result.stderr)
        data = json.loads(result.stdout)["data"]
        self.assertEqual(data["root"], str(default_root()))
        self.assertFalse(Path(data["root"]).is_relative_to(BASE))
