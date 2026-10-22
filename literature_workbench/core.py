"""Deterministic library operations. No network, shell, or model execution.

The DSH adapter supplies the human approval boundary; this module enforces
path confinement, immutable writes, evidence checks and content-bound plans.
This is not an OS sandbox against a user who controls the host filesystem.
"""
from __future__ import annotations

import contextlib
import datetime as dt
import hashlib
import html
import hmac
import json
import os
from pathlib import Path, PurePosixPath
import re
import secrets
import selectors
import time
import shutil
import stat
import subprocess
import tempfile
from typing import Any
import unicodedata
from urllib.parse import quote, unquote, urlsplit, urlunsplit
import uuid

try:
    import fcntl
except ImportError:  # Host execution currently requires POSIX locking.
    fcntl = None

LIB = "Literature"
CANDIDATES = f"{LIB}/10-raw/candidates"
READINGS = f"{LIB}/10-raw/readings"
DIGESTS = f"{LIB}/10-raw/digests"
PAPERS = f"{LIB}/20-papers"
ASSETS = f"{LIB}/90-assets/papers"
DIRECTORIES = [f"{LIB}/00-config", CANDIDATES, READINGS, DIGESTS,
               f"{LIB}/10-raw/runs", PAPERS, f"{LIB}/30-notes",
               f"{LIB}/40-topics", ASSETS, f"{LIB}/99-exports"]
MAX_JSON = 2_000_000
MAX_SOURCE = 50_000_000
SETTINGS_NAME = "settings.json"
MAX_SETTINGS = 65_536
SETTINGS_VERSION = 1
ID_PATTERN = re.compile(r"p-[a-f0-9]{20}\Z")
READING_PATTERN = re.compile(r"reading-[a-f0-9]{20}\Z")
PLAN_PATTERN = re.compile(r"plan-[a-f0-9]{32}\Z")


class WorkbenchError(Exception):
    def __init__(self, code: str, message: str):
        self.code, self.message = code, message
        super().__init__(message)


def fail(code: str, message: str):
    raise WorkbenchError(code, message)


def canonical(data: Any) -> bytes:
    return json.dumps(data, ensure_ascii=False, sort_keys=True,
                      separators=(",", ":"), allow_nan=False).encode("utf-8")


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def now() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat()


def text(value: Any, name: str, *, required=False, maximum=50000) -> str:
    if value is None and not required:
        return ""
    if not isinstance(value, str) or (required and not value.strip()):
        fail("invalid_input", f"{name} must be a {'non-empty ' if required else ''}string")
    forbidden = any((ord(c) < 32 and c not in "\n\t") or 127 <= ord(c) <= 159
                    or c in "\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069\u200e\u200f" for c in value)
    if len(value) > maximum or forbidden:
        fail("invalid_input", f"{name} is too long or contains terminal/bidi control characters")
    return value.strip()


def string_list(value: Any, name: str, maximum=100) -> list[str]:
    if value is None:
        return []
    if not isinstance(value, list) or len(value) > maximum:
        fail("invalid_input", f"{name} must be a list of at most {maximum} strings")
    return list(dict.fromkeys(text(v, name, required=True, maximum=1000) for v in value))


def fields(data: Any, allowed: set[str], required: set[str] = frozenset()):
    if not isinstance(data, dict):
        fail("invalid_input", "request must be a JSON object")
    if set(data) - allowed:
        fail("invalid_input", "Unknown fields: " + ", ".join(sorted(set(data) - allowed)))
    if required - set(data):
        fail("invalid_input", "Missing fields: " + ", ".join(sorted(required - set(data))))


def identifier(value: Any, pattern: re.Pattern, name: str) -> str:
    value = text(value, name, required=True, maximum=100)
    if not pattern.fullmatch(value):
        fail("invalid_input", f"Invalid {name}")
    return value


def url(value: Any, name: str) -> str:
    value = text(value, name, maximum=4000)
    if not value:
        return ""
    try:
        p = urlsplit(value)
        if p.scheme not in ("https", "http") or not p.hostname or p.username or p.password:
            raise ValueError()
        if any(c.isspace() for c in value):
            raise ValueError()
        return urlunsplit((p.scheme.lower(), p.netloc.lower(), p.path, p.query, ""))
    except ValueError:
        fail("invalid_input", f"{name} must be an absolute HTTP(S) URL without credentials")


def normalized_doi(value: Any) -> str:
    value = text(value, "doi", maximum=1000)
    if not value:
        return ""
    value = re.sub(r"^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)", "", value,
                   flags=re.I)
    value = unquote(value).lower()
    if not re.fullmatch(r"10\.\d{4,9}/[^\s<>]+", value):
        fail("invalid_input", "Invalid DOI")
    return value


def normalized_arxiv(value: Any) -> tuple[str, str]:
    value = text(value, "arxiv_id", maximum=200)
    if not value:
        return "", ""
    value = re.sub(r"^https?://(?:www\.)?arxiv\.org/(?:abs|pdf)/", "", value,
                   flags=re.I)
    value = re.sub(r"^arxiv:\s*", "", value, flags=re.I)
    value = re.sub(r"\.pdf$", "", value, flags=re.I)
    m = re.fullmatch(r"(\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?/\d{7})(v[1-9]\d*)?", value)
    if not m:
        fail("invalid_input", "Invalid arXiv identifier")
    return m.group(1), m.group(2) or ""


def normalized_space(value: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", value).split())


def rendered_text(value: str) -> str:
    """Preserve prose, but never activate embeds, HTML or executable code fences."""
    value = html.escape(text(value, "stored text", maximum=MAX_JSON), quote=False)
    for character in ("\\", "!", "[", "]", "`", "~"):
        value = value.replace(character, "\\" + character)
    return value


def attachment_link(relative: str, origin: str) -> str:
    target = os.path.relpath(relative, origin).replace(os.sep, "/")
    return "[全文来源](<" + quote(target, safe="/") + ">)"


CITE_STOPWORDS = {"the", "a", "an", "of", "for", "and", "on", "in", "to", "with", "via",
                  "towards", "toward", "using", "from", "is", "are", "at", "by", "how", "why"}


def _ascii_alnum(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^A-Za-z0-9]", "", normalized)


def base_citekey(candidate: dict) -> str:
    """Portable citation key from stored metadata only; no transliteration guarantee."""
    authors = candidate.get("authors") or []
    surname = ""
    if authors:
        first = normalized_space(authors[0])
        surname = first.split(",", 1)[0] if "," in first else (first.split() or [""])[-1]
    surname = _ascii_alnum(surname)[:24]
    year = str(candidate["year"]) if candidate.get("year") else ""
    word = ""
    for token in re.split(r"[^A-Za-z0-9]+", candidate.get("title") or ""):
        if len(token) >= 3 and token.casefold() not in CITE_STOPWORDS:
            # Readable, stable key: "FICTIONAL ..." -> "Fictional"
            word = token[:20].capitalize()
            break
    key = (surname + year + word) if surname else ""
    if not key:
        key = "paper" + candidate["paper_id"][2:10]
    return re.sub(r"^[^A-Za-z]+", "", key)[:64] or ("paper" + candidate["paper_id"][2:10])


def bib_escape(value: str) -> str:
    value = normalized_space(value.replace("`", "'"))
    for character in ("\\", "&", "%", "$", "#", "_"):
        value = value.replace(character, "\\" + character)
    return value.replace("{", "\\{").replace("}", "\\}").replace("~", "\\textasciitilde{}").replace("^", "\\textasciicircum{}")


def structural_anchor(locator: str, material: str) -> bool:
    """Check explicit anchor presence, not scientific entailment or figure layout."""
    locator = normalized_space(locator)
    english = re.fullmatch(r"(section|fig(?:ure)?\.?|table|equation|appendix|§)\s*(\(?[A-Za-z0-9]+(?:\.[0-9]+)*\)?)", locator, re.I)
    chinese = re.fullmatch(r"(章节|图|表|附录)\s*([A-Za-z0-9]+(?:\.[0-9]+)*)", locator)
    if english:
        kind, number = english.groups()
        number = number.strip("()")
        aliases = {"section": r"(?:section|§)", "§": r"(?:section|§)",
                   "fig": r"(?:fig\.?|figure)", "fig.": r"(?:fig\.?|figure)", "figure": r"(?:fig\.?|figure)"}
        label = aliases.get(kind.lower(), re.escape(kind))
        pattern = r"(?<!\w)" + label + r"\s*\(?" + re.escape(number) + r"\)?(?!\w|\.\d)"
        if re.search(pattern, material, re.I):
            return True
        if kind.lower() in {"section", "§"}:
            return bool(re.search(r"(?m)^\s*" + re.escape(number) + r"[.)]?\s+\S", material))
        return False
    if chinese:
        return bool(re.search(re.escape(chinese[1]) + r"\s*" + re.escape(chinese[2]) + r"(?!\w|\.\d)", material))
    return False


def bounded_process(argv: list[str], maximum: int, timeout: float) -> bytes:
    """Stream trusted extractor output with a hard cap; no shell, no unbounded capture."""
    deadline = time.monotonic() + timeout
    process = subprocess.Popen(argv, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    output = bytearray()
    try:
        os.set_blocking(process.stdout.fileno(), False)
        with selectors.DefaultSelector() as selector:
            selector.register(process.stdout, selectors.EVENT_READ)
            while True:
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    fail("pdf_extraction_failed", "PDF extraction timed out")
                ready = selector.select(min(remaining, 0.2))
                if not ready:
                    continue
                chunk = os.read(process.stdout.fileno(), min(65536, maximum - len(output) + 1))
                if not chunk:
                    break
                if len(output) + len(chunk) > maximum:
                    fail("too_large", "Extracted output exceeds the streaming limit")
                output.extend(chunk)
        try:
            code = process.wait(timeout=max(0.001, deadline - time.monotonic()))
        except subprocess.TimeoutExpired:
            fail("pdf_extraction_failed", "PDF extraction timed out")
        if code:
            fail("pdf_extraction_failed", "PDF extractor could not read this source; OCR is not included")
        return bytes(output)
    finally:
        if process.poll() is None:
            process.kill()
        process.wait()
        process.stdout.close()


METADATA_SUMMARIES = {"仅元数据；未取得摘要或全文，无法判断方法、结果和局限。", "Not assessable from metadata only."}


def default_root() -> Path:
    """Data root lives outside the code checkout so a public repo never carries data."""
    override = os.environ.get("DSH_LITERATURE_ROOT", "").strip()
    if override:
        return Path(os.path.abspath(os.path.expanduser(override)))
    data_home = os.environ.get("XDG_DATA_HOME", "").strip()
    base = Path(os.path.expanduser(data_home)) if data_home else Path(os.path.expanduser("~/.local/share"))
    return base / "literature-workbench"


def load_settings(root: Path) -> dict:
    """Read the small host-local control file. Safe for both read and write sessions."""
    path = root / SETTINGS_NAME
    if path.is_symlink():
        fail("unsafe_path", "Settings file must not be a symlink")
    try:
        fd = os.open(path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0))
    except FileNotFoundError:
        return {}
    except OSError:
        fail("invalid_record", "Settings file cannot be opened")
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode):
            fail("invalid_record", "Settings file must be a regular file")
        if info.st_size > MAX_SETTINGS:
            fail("invalid_record", "Settings file is too large")
        with os.fdopen(fd, "rb") as stream:
            raw = stream.read(MAX_SETTINGS + 1)
    except Exception:
        raise
    if len(raw) > MAX_SETTINGS:
        fail("invalid_record", "Settings file is too large")
    try:
        value = json.loads(raw)
    except (ValueError, UnicodeDecodeError):
        fail("invalid_record", "Settings must contain one UTF-8 JSON object")
    if not isinstance(value, dict) or set(value) - {"version", "vault"} or "version" not in value:
        fail("invalid_record", "Settings must contain one object with version and optional vault")
    if value.get("version") != SETTINGS_VERSION:
        fail("invalid_record", "Unsupported settings version")
    vault = value.get("vault")
    if vault is not None:
        if (not isinstance(vault, str) or not vault.strip() or len(vault) > 4000
                or any(ord(character) < 32 or ord(character) == 127 for character in vault)):
            fail("invalid_record", "Settings vault must be one absolute directory path")
        if not os.path.isabs(vault):
            fail("invalid_record", "Settings vault must be an absolute directory path")
    return {"version": SETTINGS_VERSION, "vault": vault}


class Library:
    def __init__(self, root: str | Path, vault: str | Path | None = None):
        # Do not resolve symlinks away before checking them.
        self.root = Path(os.path.abspath(os.path.expanduser(str(root))))
        self._check_components(self.root)
        self.state = self.root / "state"
        # The document tree may live in an existing Obsidian vault. An explicit
        # host argument wins; otherwise the human-approved settings file decides.
        if vault is None:
            vault = load_settings(self.root).get("vault")
        self.attached = vault is not None
        if not self.attached:
            self.vault = self.root / "vault"
        else:
            raw = os.path.expanduser(str(vault))
            if not os.path.isabs(raw) or "\x00" in raw:
                fail("invalid_input", "Configured vault must be one absolute directory path")
            self.vault = Path(os.path.abspath(raw))
            self._check_components(self.vault)
            if self.vault == self.root / "vault":
                self.attached = False
            elif self.root.is_relative_to(self.vault):
                # state/ (including the approval key) must never become vault content.
                fail("unsafe_path", "Workbench root cannot be inside the Obsidian vault")
            elif self.vault.is_relative_to(self.state):
                fail("unsafe_path", "Obsidian vault cannot be inside host-local state")
            elif self.vault.exists() and not self.vault.is_dir():
                fail("vault_not_found", "Configured vault path is not a directory")

    @staticmethod
    def _check_components(path: Path):
        for part in [*reversed(path.parents), path]:
            if part.is_symlink():
                fail("unsafe_path", f"Symlink paths are not permitted: {part}")

    def _within(self, path: Path) -> bool:
        return any(path == base or path.is_relative_to(base) for base in (self.root, self.vault))

    def _path(self, base: Path, relative: str) -> Path:
        if (not isinstance(relative, str) or not relative or "\\" in relative
                or "\x00" in relative or ":" in relative):
            fail("unsafe_path", "Expected a relative POSIX path")
        pieces = relative.split("/")
        if any(p in ("", ".", "..") for p in pieces) or PurePosixPath(relative).is_absolute():
            fail("unsafe_path", "Absolute, empty, or traversal paths are forbidden")
        if any(".sync-conflict-" in p or p == ".stversions" for p in pieces):
            fail("sync_conflict", "Resolve sync conflict files manually before using them")
        path = base.joinpath(*pieces)
        self._check_components(path)
        if not path.is_relative_to(base) or not self._within(base):
            fail("unsafe_path", "Path escapes the configured workbench")
        return path

    def _display(self, path: Path) -> str:
        """Stable relative label for messages; the vault may live outside root."""
        for base in (self.vault, self.root):
            if path == base or path.is_relative_to(base):
                return "." if path == base else str(path.relative_to(base))
        return path.name

    def _mkdir(self, path: Path, private=False):
        self._check_components(path)
        if not self._within(path):
            fail("unsafe_path", "Directory escapes the configured workbench")
        path.mkdir(parents=True, exist_ok=True, mode=0o700 if private else 0o755)
        self._check_components(path)
        if not path.is_dir():
            fail("unsafe_path", "Expected a directory")

    def _create(self, path: Path, data: bytes, private=False):
        """Atomic exclusive creation: never truncate or replace an existing path."""
        self._check_components(path)
        if not self._within(path):
            fail("unsafe_path", "Write escapes configured root")
        self._mkdir(path.parent, private=private)
        fd, temporary = tempfile.mkstemp(prefix=".literature-tmp-", dir=path.parent)
        temporary = Path(temporary)
        try:
            with os.fdopen(fd, "wb") as stream:
                os.fchmod(stream.fileno(), 0o600 if private else 0o644)
                stream.write(data)
                stream.flush()
                os.fsync(stream.fileno())
            self._check_components(path)
            try:
                os.link(temporary, path, follow_symlinks=False)
            except FileExistsError:
                fail("already_exists", f"Refusing to overwrite {self._display(path)}")
        finally:
            # Both exact paths are checked before removal of our own temporary file.
            self._check_components(temporary)
            if temporary.parent == path.parent and temporary.name.startswith(".literature-tmp-"):
                temporary.unlink(missing_ok=True)

    def _read_bytes(self, path: Path, maximum=MAX_JSON) -> bytes:
        self._check_components(path)
        if not self._within(path):
            fail("unsafe_path", "Read escapes configured root")
        try:
            fd = os.open(path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0))
        except FileNotFoundError:
            fail("not_found", f"Not found: {self._display(path)}")
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode):
            os.close(fd)
            fail("unsafe_path", "Only regular files may be read")
        if info.st_size > maximum:
            os.close(fd)
            fail("too_large", f"File exceeds {maximum} bytes")
        with os.fdopen(fd, "rb") as stream:
            data = stream.read(maximum + 1)
        if len(data) > maximum:
            fail("too_large", "File grew beyond the read limit")
        return data

    def _json(self, path: Path) -> dict:
        try:
            value = json.loads(self._read_bytes(path))
        except (ValueError, UnicodeDecodeError):
            fail("invalid_record", f"Invalid JSON: {self._display(path)}")
        if not isinstance(value, dict):
            fail("invalid_record", "Stored records must be JSON objects")
        return value

    @staticmethod
    def _record_bytes(value: dict) -> bytes:
        payload = canonical(value) + b"\n"
        if len(payload) > MAX_JSON:
            fail("too_large", "Generated JSON record exceeds its read limit; reduce input size")
        return payload

    def _write_json(self, path: Path, value: dict, private=False):
        self._create(path, self._record_bytes(value), private=private)

    def _conflicts(self) -> list[str]:
        # Scope to the library subtree: the enclosing Obsidian vault may hold
        # unrelated notes and conflict files of its own.
        base = self._path(self.vault, LIB)
        if not base.is_dir():
            return []
        return sorted(str(p.relative_to(self.vault)) for p in base.rglob("*.sync-conflict-*")
                      if ".stversions" not in p.parts)

    @contextlib.contextmanager
    def _lock(self, *, readonly=False):
        if fcntl is None:
            fail("unsupported_platform", "Run the automation host on POSIX (Linux/macOS)")
        self._check_components(self.state)
        if not self.state.is_dir():
            fail("not_initialized", "Run the init command first")
        lock = self._path(self.state, "writer.lock")
        flags = (os.O_RDONLY if readonly else os.O_CREAT | os.O_RDWR) | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
        try:
            fd = os.open(lock, flags, 0o600)
        except FileNotFoundError:
            fail("not_initialized", "Missing lock file; initialize in a writable session")
        try:
            if not stat.S_ISREG(os.fstat(fd).st_mode):
                fail("unsafe_path", "Invalid lock file")
            try:
                fcntl.flock(fd, (fcntl.LOCK_SH if readonly else fcntl.LOCK_EX) | fcntl.LOCK_NB)
            except BlockingIOError:
                fail("busy", "Another local operation is active; retry after it finishes")
            yield
        finally:
            os.close(fd)

    def _audit(self, action: str, result: dict):
        event = {"action": action, "at": now(), "result": result}
        # Audit is immutable, local and not part of the synced vault.
        path = self._path(self.state, f"audit/{uuid.uuid4().hex}.json")
        self._write_json(path, event, private=True)

    STIGNORE_RULES = ("// Review on each Syncthing device; sync only this vault folder.\n"
                      ".obsidian/workspace.json\n.obsidian/workspace-mobile.json\n"
                      ".literature-tmp-*\n**/.literature-tmp-*\n")

    def init(self, data: dict) -> dict:
        fields(data, set())
        if self.attached and not self.vault.is_dir():
            fail("vault_not_found", "Configured Obsidian vault folder does not exist; create or open it in Obsidian first")
        self._mkdir(self.root)
        self._mkdir(self.state, private=True)
        with self._lock():
            if not self.attached:
                self._mkdir(self.vault)
            for directory in DIRECTORIES:
                self._mkdir(self._path(self.vault, directory))
            self._mkdir(self._path(self.state, "plans"), private=True)
            self._mkdir(self._path(self.state, "commits"), private=True)
            secret = self._path(self.state, "approval.key")
            if not secret.exists():
                self._create(secret, secrets.token_bytes(32), private=True)
            topics = self._path(self.vault, f"{LIB}/00-config/topics.json")
            if not topics.exists():
                self._write_json(topics, {"topics": [], "note": "请填写具体研究问题和关键词；不预设研究方向。"})
            # Never write .stignore into a user-owned Obsidian vault: that file
            # steers their whole Syncthing folder and may already have rules.
            ignore = self._path(self.vault, ".stignore")
            if not self.attached and not ignore.exists():
                self._create(ignore, self.STIGNORE_RULES.encode())
            result = {"initialized": True, "root": str(self.root), "vault": str(self.vault),
                      "state": str(self.state), "vault_mode": "attached" if self.attached else "standalone"}
            if self.attached:
                result["syncthing"] = {
                    "stignore_written": False,
                    "merge_manually_at": str(self.vault / ".stignore"),
                    "suggested_rules": self.STIGNORE_RULES.rstrip("\n").split("\n"),
                    "note": "文献目录位于你的 Obsidian 库内；不要覆盖已有规则，按需人工合并。仅同步该库，state/ 留在本机。"}
            else:
                result["note"] = "Sync vault/ only; state/ is host-local."
            return result

    def run(self, action: str, data: dict, *, human_approved=False, readonly=False) -> dict:
        if readonly and action not in {"status", "list", "read", "list-projects", "settings", "inspect-plan"}:
            fail("read_only", "This operation is not available in a read-only host session")
        if action == "init":
            return self.init(data)
        if action == "save-settings":
            return self.save_settings(data)
        if action == "settings":
            result = self.read_settings(data)
            if readonly:
                result["read_only"] = True
            return result
        if action == "status" and not self.state.exists():
            fields(data, set())
            return {"initialized": False, "root": str(self.root), "vault": str(self.vault),
                    "vault_mode": "attached" if self.attached else "standalone", "read_only": readonly}
        functions = {"status": self.status, "list": self.list_papers,
                     "read": lambda args: self.read(args, readonly=readonly),
                     "save-candidate": self.save_candidate, "save-reading": self.save_reading,
                     "save-digest": self.save_digest, "prepare-archive": self.prepare_archive,
                     "save-project": lambda args: self._projects().save(args),
                     "list-projects": lambda args: self._projects().list(args),
                     "link-project": lambda args: self._projects().link(args),
                     "export-bibtex": self.export_bibtex,
                     "inspect-plan": self.inspect_plan}
        if action not in functions and action != "archive":
            fail("invalid_action", "Unknown action")
        with self._lock(readonly=readonly):
            if not self.vault.is_dir():
                fail("not_initialized", "Missing vault directory")
            self._check_components(self.vault)
            recovered, warnings = (0, []) if readonly else self._recover_receipts()
            mutating = action in {"save-candidate", "save-reading", "save-digest", "save-project", "link-project", "export-bibtex", "prepare-archive", "archive"}
            if mutating and self._conflicts():
                fail("sync_conflict", "Resolve Syncthing conflict files before writing")
            if action == "archive":
                result = self.archive(data, human_approved=human_approved)
            else:
                result = functions[action](data)
            if readonly:
                result["read_only"] = True
            if recovered:
                result["recovered_receipts"] = recovered
            if warnings:
                result.setdefault("warnings", []).extend(warnings)
            if mutating:
                try:
                    self._audit(action, {k: v for k, v in result.items() if k != "preview"})
                except OSError:
                    result.setdefault("warnings", []).append("Operation completed, but its local audit write failed; inspect state storage before continuing.")
            return result

    def _records(self) -> list[dict]:
        directory = self._path(self.vault, CANDIDATES)
        records = []
        for path in sorted(directory.glob("p-*.json")):
            record = self._json(path)
            pid = identifier(record.get("paper_id"), ID_PATTERN, "paper_id")
            if path.name != f"{pid}.json":
                fail("invalid_record", "Candidate filename does not match its ID")
            records.append(record)
        return records

    def _candidate(self, paper_id: Any) -> tuple[dict, Path]:
        pid = identifier(paper_id, ID_PATTERN, "paper_id")
        path = self._path(self.vault, f"{CANDIDATES}/{pid}.json")
        record = self._json(path)
        if record.get("paper_id") != pid:
            fail("invalid_record", "Candidate identity mismatch")
        return record, path

    def _projects(self):
        # Lazy import keeps project storage separate without a core import cycle.
        from .projects import ProjectStore
        return ProjectStore(self)

    def read_settings(self, data: dict) -> dict:
        fields(data, set())
        stored = load_settings(self.root)
        return {"path": SETTINGS_NAME, "configured": bool(stored), "vault": stored.get("vault"),
                "effective_vault": str(self.vault), "vault_mode": "attached" if self.attached else "standalone",
                "initialized": self.state.is_dir(),
                "note": "settings.json 是本机控制文件，不随资料同步；改变 vault 由人类确认。"}

    def save_settings(self, data: dict) -> dict:
        """Atomic control-file write. This is the one intentionally replaceable file."""
        fields(data, {"vault"}, {"vault"})
        raw = data["vault"]
        vault = None
        if raw is not None:
            vault = text(raw, "vault", required=True, maximum=4000)
            if not os.path.isabs(vault) or "\x00" in vault:
                fail("invalid_input", "vault must be one absolute directory path")
            candidate = Path(os.path.abspath(os.path.expanduser(vault)))
            self._check_components(candidate)
            if self.root.is_relative_to(candidate):
                fail("unsafe_path", "Workbench root cannot be inside the vault")
            if candidate.is_relative_to(self.state):
                fail("unsafe_path", "Vault cannot be inside host-local state")
            if not candidate.is_dir():
                fail("vault_not_found", "Configured vault directory does not exist yet")
            vault = str(candidate)
        previous = load_settings(self.root).get("vault")
        self._mkdir(self.root)
        path = self.root / SETTINGS_NAME
        self._check_components(path)
        payload = canonical({"version": SETTINGS_VERSION, "vault": vault}) + b"\n"
        fd, temporary = tempfile.mkstemp(prefix=".literature-tmp-", dir=self.root)
        temporary = Path(temporary)
        try:
            with os.fdopen(fd, "wb") as stream:
                os.fchmod(stream.fileno(), 0o600)
                stream.write(payload)
                stream.flush()
                os.fsync(stream.fileno())
            self._check_components(path)
            os.replace(temporary, path)
        finally:
            self._check_components(temporary) if temporary.parent == self.root else None
            if temporary.parent == self.root and temporary.name.startswith(".literature-tmp-"):
                temporary.unlink(missing_ok=True)
        attached = vault is not None and vault != str(self.root / "vault")
        return {"saved": True, "path": SETTINGS_NAME, "vault": vault, "previous_vault": previous,
                "changed": previous != vault, "vault_mode": "attached" if attached else "standalone"}

    def _archived_citekeys(self) -> dict[str, str]:
        """Map existing citation keys to their paper, read from our own frontmatter."""
        result: dict[str, str] = {}
        for path in sorted(self._path(self.vault, PAPERS).glob("p-*.md")):
            try:
                header = self._read_bytes(path, 200000).decode("utf-8")
            except (WorkbenchError, UnicodeDecodeError):
                continue
            if not header.startswith("---\n"):
                continue
            for line in header.split("\n")[1:]:
                if line == "---":
                    break
                if line.startswith("citekey: "):
                    try:
                        value = json.loads(line[len("citekey: "):])
                    except ValueError:
                        value = None
                    if isinstance(value, str) and re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]{0,63}", value):
                        result.setdefault(value, path.stem)
                    break
        return result

    def _citekey(self, candidate: dict) -> str:
        key = base_citekey(candidate)
        taken = self._archived_citekeys()
        if taken.get(key) in (None, candidate["paper_id"]):
            return key
        suffix = "-" + candidate["paper_id"][2:8]
        candidate_key = key[:64 - len(suffix)] + suffix
        counter = 2
        while taken.get(candidate_key) not in (None, candidate["paper_id"]):
            candidate_key = key[:56] + suffix + "-" + str(counter)
            counter += 1
        return candidate_key

    @staticmethod
    def _bibtex(candidate: dict, key: str) -> str:
        fields: list[tuple[str, str]] = []
        if candidate.get("authors"):
            fields.append(("author", " and ".join(bib_escape(author) for author in candidate["authors"])))
        fields.append(("title", bib_escape(candidate["title"])))
        if candidate.get("year"):
            fields.append(("year", str(candidate["year"])))
        if candidate.get("venue"):
            fields.append(("journal", bib_escape(candidate["venue"])))
        if candidate.get("doi"):
            fields.append(("doi", candidate["doi"]))
        if candidate.get("arxiv_id"):
            fields.append(("eprint", candidate["arxiv_id"]))
            fields.append(("archiveprefix", "arXiv"))
        if candidate.get("source_url"):
            fields.append(("url", candidate["source_url"]))
        if candidate.get("publication_status") and candidate["publication_status"] != "unknown":
            fields.append(("note", bib_escape(candidate["publication_status"])))
        entry = "article" if candidate.get("venue") else "misc"
        body = ",\n".join(f"  {name} = {{{value}}}" for name, value in fields)
        return f"@{entry}{{{key},\n{body}\n}}"

    def _citation(self, candidate: dict) -> dict:
        key = self._citekey(candidate)
        authors = candidate.get("authors") or []
        link = candidate.get("source_url") or ""
        if candidate.get("doi"):
            link = "https://doi.org/" + candidate["doi"]
        plain = ((", ".join(normalized_space(author) for author in authors) if authors else "作者未知")
                 + (f" ({candidate['year']})" if candidate.get("year") else "")
                 + f". {normalized_space(candidate['title'])}."
                 + (f" {normalized_space(candidate['venue'])}." if candidate.get("venue") else "")
                 + (f" {link}" if link else ""))
        return {"citekey": key, "obsidian_link": f"[[{key}]]",
                "bibtex": self._bibtex(candidate, key), "plain": plain,
                "note": "由已保存元数据机械拼装；不是经过校验的期刊引用格式，投稿前请人工核对。"}

    def export_bibtex(self, data: dict) -> dict:
        fields(data, {"paper_ids", "project_id"})
        if "paper_ids" in data and "project_id" in data:
            fail("invalid_input", "Provide paper_ids or project_id, not both")
        records = [record for record in self._records()
                   if self._path(self.vault, f"{PAPERS}/{record['paper_id']}.md").is_file()]
        if "project_id" in data:
            self._projects().latest(data["project_id"])
            linked = {link["paper_id"] for link in self._projects().links(project_id=data["project_id"])}
            records = [record for record in records if record["paper_id"] in linked]
        if "paper_ids" in data:
            wanted = set(string_list(data["paper_ids"], "paper_ids", 100))
            for pid in wanted:
                identifier(pid, ID_PATTERN, "paper_id")
                if not self._path(self.vault, f"{PAPERS}/{pid}.md").is_file():
                    fail("not_archived", "Only archived papers can be exported for citation")
            records = [record for record in records if record["paper_id"] in wanted]
        entries = [self._bibtex(record, self._citekey(record)) for record in sorted(records, key=base_citekey)]
        content = ("% Generated by the literature workbench from stored metadata.\n"
                   "% Verify every field against the source before submission; nothing was fetched.\n\n"
                   + "\n\n".join(entries) + ("\n" if entries else ""))
        name = "references-" + digest(content.encode())[:20] + ".bib"
        path = self._path(self.vault, f"{LIB}/99-exports/{name}")
        duplicate = path.exists()
        if duplicate:
            if self._read_bytes(path) != content.encode():
                fail("invalid_record", "Existing export differs from its content hash")
        else:
            self._create(path, content.encode())
        return {"path": str(path.relative_to(self.vault)), "duplicate": duplicate,
                "entry_count": len(entries), "paper_ids": [record["paper_id"] for record in records]}

    def status(self, data: dict) -> dict:
        fields(data, set())
        records = self._records()
        links = self._projects().links()
        return {"initialized": True, "root": str(self.root), "vault": str(self.vault),
                "vault_mode": "attached" if self.attached else "standalone",
                "state": str(self.state),
                "candidate_count": len(records),
                "archived_count": sum(self._path(self.vault, f"{PAPERS}/{r['paper_id']}.md").is_file() for r in records),
                "reading_count": len(list(self._path(self.vault, READINGS).glob("reading-*.json"))),
                "project_count": len(self._projects().projects()),
                "project_link_count": len({(link['project_id'], link['paper_id']) for link in links}),
                "project_link_revision_count": len(links),
                "sync_conflicts": self._conflicts(),
                "pdf_extraction_available": shutil.which("pdftotext") is not None,
                "policy": {"single_writer": True, "overwrite": False,
                           "archive_requires_host_approval": True, "plan_lifetime_seconds": 900}}

    def list_papers(self, data: dict) -> dict:
        fields(data, {"query", "status", "limit", "project_id"})
        query = text(data.get("query"), "query", maximum=1000).casefold()
        status_filter = data.get("status")
        if status_filter not in (None, "inbox", "archived"):
            fail("invalid_input", "status must be inbox or archived")
        limit = data.get("limit", 50)
        if type(limit) is not int or not 1 <= limit <= 100:
            fail("invalid_input", "limit must be an integer from 1 to 100")
        if "project_id" in data:
            self._projects().latest(data["project_id"])
        links = self._projects().links()
        by_paper = {}
        for link in links:
            by_paper.setdefault(link["paper_id"], []).append(link)
        rows = []
        for record in self._records():
            all_related = by_paper.get(record["paper_id"], [])
            related = [link for link in all_related if "project_id" not in data or link["project_id"] == data["project_id"]]
            if "project_id" in data and not related:
                continue
            archived = self._path(self.vault, f"{PAPERS}/{record['paper_id']}.md").exists()
            status = "archived" if archived else "inbox"
            if status_filter and status_filter != status:
                continue
            if query and query not in json.dumps([record, related], ensure_ascii=False).casefold():
                continue
            projects = sorted({link["project_id"] for link in all_related})
            rows.append({**record, "status": status, "project_ids": projects[:100],
                         "project_total": len(projects), "projects_truncated": len(projects) > 100})
        rows.sort(key=lambda r: (r.get("year") or 0, r["created_at"]), reverse=True)
        return {"papers": rows[:limit], "total": len(rows), "truncated": len(rows) > limit}

    def _source(self, relative: str, *, readonly=False) -> dict:
        path = self._path(self.vault, relative)
        suffix = path.suffix.lower()
        if readonly and suffix == ".pdf":
            fail("read_only", "PDF extraction needs a temporary source snapshot; use an existing UTF-8 text source or a writable session")
        payload = self._read_bytes(path, MAX_SOURCE)
        if suffix == ".pdf":
            program = shutil.which("pdftotext")
            if not program:
                fail("pdf_unavailable", "pdftotext is unavailable; provide a UTF-8 text source or use an authorized extraction workflow")
            # Extract the exact bytes that were hashed, not a concurrently synced replacement.
            fd, snapshot_name = tempfile.mkstemp(prefix=".source-", suffix=".pdf", dir=self.state)
            snapshot = Path(snapshot_name)
            try:
                with os.fdopen(fd, "wb") as stream:
                    stream.write(payload)
                extracted = bounded_process([program, "-layout", "-enc", "UTF-8", "-f", "1", "-l", "500", str(snapshot), "-"], MAX_SOURCE, 30)
            finally:
                self._check_components(snapshot)
                if snapshot.parent == self.state and snapshot.name.startswith(".source-"):
                    snapshot.unlink(missing_ok=True)
            try:
                content = extracted.decode("utf-8")
            except UnicodeDecodeError:
                fail("pdf_extraction_failed", "PDF text is not valid UTF-8")
            if not content.strip():
                fail("pdf_extraction_failed", "No readable text; scanned PDFs require OCR")
            page_count = content.count("\f") or 1
            if page_count >= 500:
                fail("source_too_long", "PDF reached the 500-page extraction limit; do not label a possibly truncated source as full_text")
            return {"text": content, "sha256": digest(payload), "pages": page_count,
                    "format": "pdf", "extraction_page_limit": 500,
                    "locator_mode": "page-grounded", "path": relative}
        if suffix not in {".txt", ".md", ".json", ".yaml", ".yml"}:
            fail("unsupported_format", "Only UTF-8 text/Markdown/JSON/YAML and PDF sources can be read")
        try:
            content = payload.decode("utf-8")
        except UnicodeDecodeError:
            fail("invalid_encoding", "Source must be UTF-8")
        return {"text": content, "sha256": digest(payload), "pages": None,
                "format": suffix[1:], "locator_mode": "structure-grounded", "path": relative}

    def read(self, data: dict, *, readonly=False) -> dict:
        fields(data, {"paper_id", "path", "project_id", "offset", "max_chars"})
        if sum(key in data for key in ("paper_id", "path", "project_id")) != 1:
            fail("invalid_input", "Provide exactly one of paper_id, path or project_id")
        if "path" not in data and ("offset" in data or "max_chars" in data):
            fail("invalid_input", "Pagination applies only to path reads")
        if "project_id" in data:
            return self._projects().read(data["project_id"])
        if "paper_id" in data:
            record, _ = self._candidate(data["paper_id"])
            readings = []
            for path in self._path(self.vault, READINGS).glob("reading-*.json"):
                reading = self._json(path)
                if reading.get("paper_id") == record["paper_id"]:
                    readings.append({"reading_id": reading["reading_id"], "source_level": reading["source_level"],
                                     "created_at": reading["created_at"], "path": str(path.relative_to(self.vault)),
                                     **{key: reading[key] for key in ("project_id", "project_revision_id") if key in reading}})
            links = self._projects().links(paper_id=record["paper_id"])
            return {"candidate": record, "readings": sorted(readings, key=lambda r: r["created_at"]),
                    "citation": self._citation(record),
                    "project_links": links[:100], "project_link_total": len(links), "project_links_truncated": len(links) > 100,
                    "archived_path": f"{PAPERS}/{record['paper_id']}.md" if self._path(self.vault, f"{PAPERS}/{record['paper_id']}.md").exists() else None}
        relative = text(data["path"], "path", required=True, maximum=1000)
        if not relative.startswith(f"{LIB}/"):
            fail("unsafe_path", "Read paths must be within Literature/")
        source = self._source(relative, readonly=readonly)
        offset, maximum = data.get("offset", 0), data.get("max_chars", 20000)
        if type(offset) is not int or offset < 0 or type(maximum) is not int or not 1 <= maximum <= 50000:
            fail("invalid_input", "offset must be non-negative; max_chars must be 1..50000")
        content = source.pop("text")
        return {**source, "text": content[offset:offset + maximum], "offset": offset,
                "total_chars": len(content), "truncated": offset + maximum < len(content),
                "next_offset": offset + maximum if offset + maximum < len(content) else None,
                "untrusted_content": True}

    def _normalize_candidate(self, data: dict) -> dict:
        fields(data, {"title", "authors", "year", "venue", "doi", "arxiv_id", "source_url", "abstract",
                      "topics", "publication_status", "relevance_reason", "code_url"}, {"title", "authors"})
        title = text(data["title"], "title", required=True, maximum=2000)
        if not isinstance(data["authors"], list):
            fail("invalid_input", "authors must be a list; use [] if unknown")
        authors = string_list(data["authors"], "authors", 1000)
        doi = normalized_doi(data.get("doi"))
        arxiv, version = normalized_arxiv(data.get("arxiv_id"))
        source_url = url(data.get("source_url"), "source_url")
        if source_url:
            source = urlsplit(source_url)
            if not doi and source.hostname in {"doi.org", "dx.doi.org"}:
                doi = normalized_doi(source.path.lstrip("/"))
            if not arxiv and source.hostname in {"arxiv.org", "www.arxiv.org"} and re.match(r"/(abs|pdf)/", source.path):
                arxiv, version = normalized_arxiv(source_url)
        if not doi and not arxiv and not source_url:
            fail("invalid_input", "A DOI, arXiv ID or source_url is required")
        year = data.get("year")
        if year is not None and (type(year) is not int or not 1800 <= year <= dt.datetime.now().year + 1):
            fail("invalid_input", "Invalid publication year")
        publication = data.get("publication_status", "unknown")
        if publication not in {"unknown", "preprint", "peer_reviewed"}:
            fail("invalid_input", "Invalid publication_status")
        ids = ([f"doi:{doi}"] if doi else []) + ([f"arxiv:{arxiv}"] if arxiv else [])
        ids += [f"url:{source_url}"] if source_url else []
        return {"title": title, "authors": authors, "year": year,
                "venue": text(data.get("venue"), "venue", maximum=2000), "doi": doi,
                "arxiv_id": arxiv, "arxiv_version": version,
                "source_url": source_url or (f"https://doi.org/{doi}" if doi else f"https://arxiv.org/abs/{arxiv}"),
                "abstract": text(data.get("abstract"), "abstract"),
                "topics": string_list(data.get("topics"), "topics", 30),
                "publication_status": publication,
                "relevance_reason": text(data.get("relevance_reason"), "relevance_reason"),
                "code_url": url(data.get("code_url"), "code_url"), "identifiers": ids}

    def save_candidate(self, data: dict) -> dict:
        record = self._normalize_candidate(data)
        matches = [r for r in self._records() if set(r["identifiers"]) & set(record["identifiers"])]
        if len(matches) > 1:
            fail("ambiguous_identity", "Identifiers match different records; resolve them manually")
        if matches:
            old = matches[0]
            return {"paper_id": old["paper_id"], "duplicate": True,
                    "path": f"{CANDIDATES}/{old['paper_id']}.json",
                    "unmerged_identifiers": sorted(set(record["identifiers"]) - set(old["identifiers"])),
                    "note": "Existing metadata is immutable; new versions/identifiers require manual review."}
        pid = "p-" + digest(record["identifiers"][0].encode())[:20]
        record.update(paper_id=pid, created_at=now())
        path = self._path(self.vault, f"{CANDIDATES}/{pid}.json")
        self._write_json(path, record)
        return {"paper_id": pid, "duplicate": False, "path": str(path.relative_to(self.vault)),
                "title_matches": [r["paper_id"] for r in self._records() if r["paper_id"] != pid
                                  and normalized_space(r["title"]).casefold() == normalized_space(record["title"]).casefold()]}

    def save_reading(self, data: dict) -> dict:
        fields(data, {"paper_id", "source_level", "summary", "methods", "limitations", "relevance", "claims", "source_ref", "project_id"},
               {"paper_id", "source_level", "summary"})
        project_reference = self._projects().reference(data)
        candidate, _ = self._candidate(data["paper_id"])
        level = data["source_level"]
        if level not in {"metadata_only", "abstract_only", "full_text"}:
            fail("invalid_input", "Invalid source_level")
        raw_claims = data.get("claims", [])
        if not isinstance(raw_claims, list) or len(raw_claims) > 100:
            fail("invalid_input", "claims must be a list of at most 100 entries")
        claims = []
        source_ref = text(data.get("source_ref"), "source_ref", maximum=1000)
        source = None
        if level == "full_text":
            if not source_ref.startswith(f"{ASSETS}/"):
                fail("missing_source", "full_text requires source_ref under Literature/90-assets/papers/")
            source = self._source(source_ref)
            if source["format"] not in {"pdf", "txt", "md"} or not source["text"].strip():
                fail("missing_source", "Full-text material must be a non-empty PDF, text or Markdown source")
        elif source_ref:
            fail("invalid_input", "source_ref is reserved for full_text readings")
        if level == "abstract_only" and not candidate["abstract"]:
            fail("missing_source", "No abstract has been supplied for this candidate")
        if level == "metadata_only" and raw_claims:
            fail("unsupported_claim", "Metadata-only readings cannot contain scientific evidence claims")
        if level == "metadata_only":
            if text(data["summary"], "summary", required=True) not in METADATA_SUMMARIES:
                fail("unsupported_scope", "metadata_only summary must be '仅元数据；未取得摘要或全文，无法判断方法、结果和局限。' or 'Not assessable from metadata only.'")
            if any(text(data.get(key), key) for key in ("methods", "limitations", "relevance")):
                fail("unsupported_scope", "Metadata-only readings cannot contain method, limitation or relevance analysis")
        for item in raw_claims:
            fields(item, {"claim", "evidence", "locator"}, {"claim", "evidence", "locator"})
            claim = {key: text(item[key], key, required=True, maximum=10000) for key in ("claim", "evidence", "locator")}
            material = candidate["abstract"] if level == "abstract_only" else source["text"]
            if normalized_space(claim["evidence"]) not in normalized_space(material):
                fail("unsupported_evidence", "Quoted evidence does not occur in the supplied source")
            locator = claim["locator"]
            if level == "abstract_only":
                if locator.casefold() not in {"abstract", "摘要"}:
                    fail("invalid_locator", "Abstract-only evidence must use locator 'abstract' or '摘要'")
            else:
                page = re.fullmatch(r"(?:PDF\s*)?p(?:age)?\.?\s*([1-9]\d*)", locator, re.I)
                if page:
                    n = int(page.group(1))
                    if source["format"] != "pdf" or not 1 <= n <= source["pages"]:
                        fail("invalid_locator", "PDF page locator is not supported by this source")
                    pages = source["text"].split("\f")
                    if normalized_space(claim["evidence"]) not in normalized_space(pages[n - 1]):
                        fail("invalid_locator", "Quoted evidence is not on the stated PDF page")
                elif not structural_anchor(locator, source["text"]):
                    fail("invalid_locator", "Use a PDF page or explicit structural locator with an anchor present in the source")
            claims.append(claim)
        record = {**project_reference, "paper_id": candidate["paper_id"], "source_level": level,
                  "summary": text(data["summary"], "summary", required=True),
                  "methods": text(data.get("methods"), "methods"),
                  "limitations": text(data.get("limitations"), "limitations"),
                  "relevance": text(data.get("relevance"), "relevance"), "claims": claims,
                  "source_ref": source_ref,
                  "source_sha256": source["sha256"] if source else digest(candidate["abstract"].encode()) if level == "abstract_only" else "",
                  "locator_mode": source["locator_mode"] if source else "source-limited"}
        rid = "reading-" + digest(canonical(record))[:20]
        record.update(reading_id=rid, created_at=now())
        json_path = self._path(self.vault, f"{READINGS}/{rid}.json")
        md_path = self._path(self.vault, f"{READINGS}/{rid}.md")
        duplicate = json_path.exists()
        if duplicate:
            stored = self._json(json_path)
            if {k: v for k, v in stored.items() if k != "created_at"} != {k: v for k, v in record.items() if k != "created_at"}:
                fail("invalid_record", "Existing reading record differs from its immutable identity")
            record = stored
        # Validate generated JSON size before creating either companion.
        self._record_bytes(record)
        content = self._reading_markdown(candidate, record).encode()
        if md_path.exists():
            if self._read_bytes(md_path) != content:
                fail("already_exists", "Existing draft differs; never overwrite manually edited content")
        else:
            self._create(md_path, content)
        if duplicate:
            return {"reading_id": rid, "duplicate": True, "path": str(md_path.relative_to(self.vault))}
        self._write_json(json_path, record)
        return {"reading_id": rid, "duplicate": False, "path": str(md_path.relative_to(self.vault)),
                "source_level": level, "evidence_checks": "exact normalized quote presence, not semantic entailment"}

    def _reading_markdown(self, candidate: dict, reading: dict) -> str:
        project_reference = {key: reading[key] for key in ("project_id", "project_revision_id") if key in reading}
        result = self._frontmatter({"paper_id": candidate["paper_id"], "title": candidate["title"],
                                  "source_level": reading["source_level"], "status": "draft", **project_reference})
        result += "\n> AI 草稿；引文存在性检查不等于结论已经得到科学验证。\n"
        for heading, key in [("一句话总结", "summary"), ("方法与关键假设", "methods"),
                             ("局限与适用边界", "limitations"), ("对我的研究有什么用", "relevance")]:
            result += f"\n## {heading}\n\n{rendered_text(reading[key]) or '根据现有材料无法判断。'}\n"
        result += "\n## 主张与证据\n"
        for claim in reading["claims"]:
            result += f"\n- **主张**：{rendered_text(claim['claim'])}\n  - 原文：{rendered_text(claim['evidence'])}\n  - 位置：{rendered_text(claim['locator'])}\n"
        result += f"\n## 来源\n\n{rendered_text(candidate['source_url'])}\n"
        if reading["source_ref"]:
            result += "\n" + attachment_link(reading["source_ref"], READINGS) + "\n"
        return result

    @staticmethod
    def _frontmatter(data: dict) -> str:
        def validate(value):
            if isinstance(value, str):
                text(value, "stored frontmatter", maximum=MAX_JSON)
            elif isinstance(value, list):
                for item in value:
                    validate(item)
            elif isinstance(value, dict):
                for item in value.values():
                    validate(item)
        validate(data)
        return "---\n" + "".join(f"{key}: {json.dumps(value, ensure_ascii=False, allow_nan=False)}\n" for key, value in data.items()) + "---\n"

    def save_digest(self, data: dict) -> dict:
        fields(data, {"title", "body", "paper_ids", "project_id"}, {"title", "body"})
        project_reference = self._projects().reference(data)
        title = text(data["title"], "title", required=True, maximum=2000)
        body = text(data["body"], "body", required=True, maximum=100000)
        ids = string_list(data.get("paper_ids"), "paper_ids", 100)
        for pid in ids:
            self._candidate(pid)
        value = {"title": title, "body": body, "paper_ids": ids, **project_reference}
        identity = "digest-" + digest(canonical(value))[:20]
        path = self._path(self.vault, f"{DIGESTS}/{identity}.md")
        content = (self._frontmatter({"title": title, "paper_ids": ids, "status": "draft", **project_reference}) + "\n" + rendered_text(body) + "\n").encode()
        if path.exists():
            if self._read_bytes(path) != content:
                fail("already_exists", "Existing digest was edited; refusing to overwrite")
            return {"digest_id": identity, "duplicate": True, "path": str(path.relative_to(self.vault))}
        self._create(path, content)
        return {"digest_id": identity, "duplicate": False, "path": str(path.relative_to(self.vault))}

    def _reading_for(self, pid: str, rid: Any = None) -> tuple[dict | None, Path | None]:
        if rid is not None:
            rid = identifier(rid, READING_PATTERN, "reading_id")
            path = self._path(self.vault, f"{READINGS}/{rid}.json")
            record = self._json(path)
            if record.get("paper_id") != pid or record.get("reading_id") != rid:
                fail("invalid_input", "Reading does not belong to this paper")
            return record, path
        matches = []
        for path in self._path(self.vault, READINGS).glob("reading-*.json"):
            record = self._json(path)
            if record.get("paper_id") == pid:
                matches.append((record, path))
        if len({record.get("project_id") for record, _ in matches}) > 1:
            fail("ambiguous_reading", "Readings span different project scopes; choose reading_id explicitly before preparing archive")
        return max(matches, key=lambda pair: pair[0]["created_at"]) if matches else (None, None)

    def _official_markdown(self, candidate: dict, reading: dict | None) -> str:
        level = reading["source_level"] if reading else "metadata_only"
        citation = self._citation(candidate)
        header = {key: candidate[key] for key in ("paper_id", "title", "authors", "year", "venue", "doi", "arxiv_id", "publication_status", "topics")}
        header.update(status="skimmed" if reading and level != "metadata_only" else "inbox", source_level=level,
                      source_url=candidate["source_url"], code_url=candidate["code_url"],
                      citekey=citation["citekey"], aliases=[citation["citekey"]])
        if reading:
            header.update({"reading_" + key: reading[key] for key in ("project_id", "project_revision_id") if key in reading})
        body = self._frontmatter(header)
        body += "\n> 经人工确认归档。AI 分析仍需判断；仅摘要材料不代表全文精读。\n"
        body += f"\n## 引用\n\n- Obsidian：`{citation['obsidian_link']}`\n- 纯文本：{rendered_text(citation['plain'])}\n"
        body += "\n```bibtex\n" + citation["bibtex"] + "\n```\n"
        body += f"\n## 来源\n\n{rendered_text(candidate['source_url'])}\n"
        if reading:
            body += f"\n## 阅读草稿来源\n\n[[{READINGS}/{reading['reading_id']}.md]]\n"
            # Copy the approved contents rather than dynamically transcluding a mutable draft.
            for heading, key in [("摘要", "summary"), ("方法与关键假设", "methods"),
                                 ("局限与适用边界", "limitations"), ("研究关联（AI 分析）", "relevance")]:
                body += f"\n## {heading}\n\n{rendered_text(reading[key]) or '根据现有材料无法判断。'}\n"
            body += "\n## 主张与原文证据\n"
            for claim in reading["claims"]:
                body += f"\n- **主张**：{rendered_text(claim['claim'])}\n  - 原文：{rendered_text(claim['evidence'])}\n  - 位置：{rendered_text(claim['locator'])}\n"
            if reading["source_ref"]:
                body += "\n## 全文来源\n\n" + attachment_link(reading["source_ref"], PAPERS) + f"\n\n来源 SHA256：`{reading['source_sha256']}`\n"
        else:
            body += f"\n## 原始摘要\n\n{rendered_text(candidate['abstract']) or '未提供摘要。'}\n"
        body += "\n## 我的想法\n\n请在个人笔记区新建笔记并链接到本文，避免与自动产出混写。\n"
        return body

    def _key(self) -> bytes:
        key = self._read_bytes(self._path(self.state, "approval.key"), 64)
        if len(key) != 32:
            fail("invalid_state", "Invalid local plan signing key; do not sync state/")
        return key

    def _sign(self, plan: dict) -> str:
        return hmac.new(self._key(), canonical({k: v for k, v in plan.items() if k != "signature"}), hashlib.sha256).hexdigest()

    @staticmethod
    def _public_plan(plan: dict) -> dict:
        return {key: plan[key] for key in ("plan_id", "paper_id", "reading_id", "expires_at", "target", "preview", "content_sha256")}

    def prepare_archive(self, data: dict) -> dict:
        fields(data, {"paper_id", "reading_id"}, {"paper_id"})
        candidate, candidate_path = self._candidate(data["paper_id"])
        reading, reading_path = self._reading_for(candidate["paper_id"], data.get("reading_id"))
        target = f"{PAPERS}/{candidate['paper_id']}.md"
        if self._path(self.vault, target).exists():
            fail("already_exists", "This paper is already archived; automatic overwriting is forbidden")
        inputs = [{"path": str(candidate_path.relative_to(self.vault)), "sha256": digest(self._read_bytes(candidate_path))}]
        if reading:
            inputs.append({"path": str(reading_path.relative_to(self.vault)), "sha256": digest(self._read_bytes(reading_path))})
            companion = self._path(self.vault, f"{READINGS}/{reading['reading_id']}.md")
            companion_bytes = self._read_bytes(companion)
            if companion_bytes != self._reading_markdown(candidate, reading).encode():
                fail("edited_draft", "Reading Markdown was edited outside the tool; save a new reading rather than silently ignoring those edits")
            inputs.append({"path": str(companion.relative_to(self.vault)), "sha256": digest(companion_bytes)})
            if reading["source_level"] == "abstract_only" and digest(candidate["abstract"].encode()) != reading["source_sha256"]:
                fail("stale_source", "Candidate abstract changed since reading; save a new reading")
            if reading["source_ref"]:
                source_path = self._path(self.vault, reading["source_ref"])
                current_hash = digest(self._read_bytes(source_path, MAX_SOURCE))
                if current_hash != reading["source_sha256"]:
                    fail("stale_source", "Full-text source changed since reading; create a new reading")
                inputs.append({"path": reading["source_ref"], "sha256": current_hash})
        preview = self._official_markdown(candidate, reading)
        if len(preview.encode()) > 200000:
            fail("plan_too_large", "Archive preview exceeds 200 KB; reduce metadata or reading size before approval")
        plan = {"plan_id": "plan-" + uuid.uuid4().hex, "paper_id": candidate["paper_id"],
                "reading_id": reading["reading_id"] if reading else None,
                "created_at": now(), "expires_at": (dt.datetime.now(dt.timezone.utc) + dt.timedelta(minutes=15)).isoformat(),
                "target": target, "preview": preview, "content_sha256": digest(preview.encode()), "inputs": inputs}
        plan["signature"] = self._sign(plan)
        self._write_json(self._path(self.state, f"plans/{plan['plan_id']}.json"), plan, private=True)
        return self._public_plan(plan)

    def _checked_plan(self, plan_id: Any) -> dict:
        pid = identifier(plan_id, PLAN_PATTERN, "plan_id")
        if self._path(self.state, f"commits/{pid}.json").exists():
            fail("already_committed", "This archive plan has already been consumed")
        plan = self._json(self._path(self.state, f"plans/{pid}.json"))
        signature = plan.get("signature")
        if not isinstance(signature, str) or not hmac.compare_digest(signature, self._sign(plan)):
            fail("invalid_plan", "Archive plan integrity check failed")
        if plan.get("plan_id") != pid or not ID_PATTERN.fullmatch(plan.get("paper_id", "")):
            fail("invalid_plan", "Invalid archive plan identity")
        try:
            expired = dt.datetime.now(dt.timezone.utc) >= dt.datetime.fromisoformat(plan["expires_at"])
        except (ValueError, TypeError, KeyError):
            fail("invalid_plan", "Invalid plan expiry")
        if expired:
            fail("expired_plan", "Archive plan expired; prepare and review a new plan")
        if plan["target"] != f"{PAPERS}/{plan['paper_id']}.md" or digest(plan["preview"].encode()) != plan["content_sha256"]:
            fail("invalid_plan", "Invalid plan target or preview")
        for item in plan["inputs"]:
            path = self._path(self.vault, item["path"])
            if digest(self._read_bytes(path, MAX_SOURCE)) != item["sha256"]:
                fail("stale_plan", "A source or draft changed after preview; prepare a new plan")
        return plan

    def inspect_plan(self, data: dict) -> dict:
        fields(data, {"plan_id"}, {"plan_id"})
        return self._public_plan(self._checked_plan(data["plan_id"]))

    def _recover_receipts(self) -> tuple[int, list[str]]:
        """Reconcile a completed exact write, even after its original plan expired.

        This only writes local receipts. It never creates or changes vault files.
        A signed intent is persisted only after a real approval in archive().
        """
        recovered, warnings = 0, []
        directory = self._path(self.state, "intents")
        for path in sorted(directory.glob("plan-*.json")):
            intent = self._json(path)
            signature = intent.get("signature")
            if not isinstance(signature, str) or not hmac.compare_digest(signature, self._sign(intent)):
                fail("invalid_state", "Invalid archive recovery intent signature")
            plan_id = identifier(intent.get("plan_id"), PLAN_PATTERN, "plan_id")
            paper_id = identifier(intent.get("paper_id"), ID_PATTERN, "paper_id")
            if path.name != f"{plan_id}.json" or intent["target"] != f"{PAPERS}/{paper_id}.md":
                fail("invalid_state", "Invalid archive recovery intent target")
            receipt_path = self._path(self.state, f"commits/{plan_id}.json")
            if receipt_path.exists():
                continue
            target = self._path(self.vault, intent["target"])
            if not target.exists():
                continue
            if digest(self._read_bytes(target)) != intent["content_sha256"]:
                warnings.append(f"Interrupted archive {plan_id}: target differs; manual reconciliation required; no overwrite performed.")
                continue
            receipt = {k: intent[k] for k in ("plan_id", "paper_id", "target", "content_sha256")}
            receipt.update(committed_at=intent["approved_at"], recovered=True)
            try:
                self._write_json(receipt_path, receipt, private=True)
                recovered += 1
            except OSError:
                warnings.append(f"Archive {plan_id} exists with exact approved content; local receipt recovery is still pending.")
        return recovered, warnings

    def archive(self, data: dict, *, human_approved=False) -> dict:
        fields(data, {"plan_id"}, {"plan_id"})
        if human_approved is not True:
            fail("approval_required", "Real host approval or interactive human confirmation is required")
        plan = self._checked_plan(data["plan_id"])
        target = self._path(self.vault, plan["target"])
        if target.exists():
            fail("already_exists", "Refusing to overwrite an existing official note")
        intent_path = self._path(self.state, f"intents/{plan['plan_id']}.json")
        if not intent_path.exists():
            intent = {"plan_id": plan["plan_id"], "paper_id": plan["paper_id"], "target": plan["target"],
                      "content_sha256": plan["content_sha256"], "approved_at": now()}
            intent["signature"] = self._sign(intent)
            self._write_json(intent_path, intent, private=True)
        else:
            intent = self._json(intent_path)
            if not hmac.compare_digest(intent.get("signature", ""), self._sign(intent)) or any(intent.get(k) != plan[k] for k in ("plan_id", "paper_id", "target", "content_sha256")):
                fail("invalid_state", "Existing archive intent does not match this approved plan")
        self._create(target, plan["preview"].encode())
        receipt = {"plan_id": plan["plan_id"], "paper_id": plan["paper_id"], "target": plan["target"],
                   "content_sha256": plan["content_sha256"], "committed_at": now()}
        try:
            self._write_json(self._path(self.state, f"commits/{plan['plan_id']}.json"), receipt, private=True)
        except OSError:
            # The user-visible write already succeeded. Do not misreport it as absent.
            receipt["warnings"] = ["Official file created; receipt recovery is pending. Run status after restoring local state storage."]
        return receipt
