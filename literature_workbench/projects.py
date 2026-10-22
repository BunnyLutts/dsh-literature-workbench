"""Immutable, portable project metadata; never stores or opens project directories.

Loaded lazily by Library after core initialization. All filesystem operations use
Library's checked, bounded and exclusively-created records under the shared vault.
"""
from __future__ import annotations

import re

from .core import (LIB, ID_PATTERN, canonical, digest, fail, fields, identifier,
                   now, string_list, text)

PROJECTS = f"{LIB}/10-raw/projects"
LINKS = f"{LIB}/10-raw/project-links"
PROJECT_PATTERN = re.compile(r"[a-z][a-z0-9_-]{0,63}\Z")
REVISION_PATTERN = re.compile(r"project-[a-f0-9]{20}\Z")
LINK_PATTERN = re.compile(r"project-link-[a-f0-9]{20}\Z")
RELATIONS = {"related", "background", "baseline", "method", "dataset"}
PROJECT_FIELDS = {"project_id", "name", "research_question", "description", "keywords", "exclusions"}


class ProjectStore:
    def __init__(self, library):
        self.library = library

    def _path(self, relative):
        return self.library._path(self.library.vault, relative)

    @staticmethod
    def normalize(data):
        fields(data, PROJECT_FIELDS, {"project_id", "name", "research_question"})
        return {"project_id": identifier(data["project_id"], PROJECT_PATTERN, "project_id"),
                "name": text(data["name"], "name", required=True, maximum=200),
                "research_question": text(data["research_question"], "research_question", required=True, maximum=10000),
                "description": text(data.get("description"), "description", maximum=20000),
                "keywords": string_list(data.get("keywords"), "keywords", 30),
                "exclusions": string_list(data.get("exclusions"), "exclusions", 30)}

    @staticmethod
    def _revision_id(value):
        return "project-" + digest(canonical(value))[:20]

    def _read_revision(self, path, project_id):
        value = self.library._json(path)
        fields(value, PROJECT_FIELDS | {"revision_id", "created_at"}, PROJECT_FIELDS | {"revision_id", "created_at"})
        normalized = self.normalize({key: value[key] for key in PROJECT_FIELDS})
        revision = self._revision_id(normalized)
        if value["project_id"] != project_id or value["revision_id"] != revision or path.name != revision + ".json":
            fail("invalid_record", "Project revision identity or content hash mismatch")
        text(value["created_at"], "created_at", required=True, maximum=100)
        return value

    def revisions(self, project_id):
        project_id = identifier(project_id, PROJECT_PATTERN, "project_id")
        directory = self._path(f"{PROJECTS}/{project_id}")
        values = [self._read_revision(path, project_id) for path in directory.glob("project-*.json")]
        return sorted(values, key=lambda value: (value["created_at"], value["revision_id"]), reverse=True)

    def latest(self, project_id):
        values = self.revisions(project_id)
        if not values:
            fail("not_found", "Project is not registered; save a minimal project description first")
        return values[0]

    def reference(self, data):
        if "project_id" not in data:
            return {}
        project = self.latest(data["project_id"])
        return {"project_id": project["project_id"], "project_revision_id": project["revision_id"]}

    def save(self, data):
        value = self.normalize(data)
        revision = self._revision_id(value)
        path = self._path(f"{PROJECTS}/{value['project_id']}/{revision}.json")
        if path.exists():
            stored = self._read_revision(path, value["project_id"])
            return {"project_id": value["project_id"], "revision_id": revision, "duplicate": True,
                    "path": str(path.relative_to(self.library.vault)), "created_at": stored["created_at"]}
        value.update(revision_id=revision, created_at=now())
        self.library._write_json(path, value)
        return {"project_id": value["project_id"], "revision_id": revision, "duplicate": False,
                "path": str(path.relative_to(self.library.vault)), "created_at": value["created_at"]}

    def projects(self):
        result = []
        for path in self._path(PROJECTS).glob("*"):
            if path.is_dir():
                result.append(self.latest(path.name))
        return sorted(result, key=lambda value: value["project_id"])

    def list(self, data):
        fields(data, {"query", "limit"})
        query = text(data.get("query"), "query", maximum=1000).casefold()
        limit = data.get("limit", 50)
        if type(limit) is not int or not 1 <= limit <= 100:
            fail("invalid_input", "limit must be an integer from 1 to 100")
        values = [value for value in self.projects() if not query or query in canonical(value).decode().casefold()]
        summaries = [{"project_id": value["project_id"], "name": value["name"], "revision_id": value["revision_id"],
                      "research_question_preview": value["research_question"][:1000],
                      "research_question_truncated": len(value["research_question"]) > 1000,
                      "created_at": value["created_at"]} for value in values[:limit]]
        return {"projects": summaries, "total": len(values), "truncated": len(values) > limit}

    def _link_value(self, data):
        fields(data, {"project_id", "paper_id", "relevance_reason", "relation"}, {"project_id", "paper_id", "relevance_reason"})
        reference = self.reference(data)
        candidate, _ = self.library._candidate(data["paper_id"])
        relation = data.get("relation", "related")
        if not isinstance(relation, str) or relation not in RELATIONS:
            fail("invalid_input", "Unknown project-paper relation")
        return {**reference, "paper_id": candidate["paper_id"], "relation": relation,
                "relevance_reason": text(data["relevance_reason"], "relevance_reason", required=True, maximum=5000)}

    def _read_link(self, path):
        value = self.library._json(path)
        keys = {"project_id", "project_revision_id", "paper_id", "relation", "relevance_reason", "link_id", "created_at"}
        fields(value, keys, keys)
        project_id = identifier(value["project_id"], PROJECT_PATTERN, "project_id")
        revision = identifier(value["project_revision_id"], REVISION_PATTERN, "project_revision_id")
        identifier(value["paper_id"], ID_PATTERN, "paper_id")
        if not isinstance(value["relation"], str) or value["relation"] not in RELATIONS:
            fail("invalid_record", "Unknown stored project relation")
        text(value["relevance_reason"], "relevance_reason", required=True, maximum=5000)
        text(value["created_at"], "created_at", required=True, maximum=100)
        payload = {key: item for key, item in value.items() if key not in {"link_id", "created_at"}}
        identity = "project-link-" + digest(canonical(payload))[:20]
        if value["link_id"] != identity or path.name != identity + ".json" or path.parent.name != project_id:
            fail("invalid_record", "Project association identity or content hash mismatch")
        self._read_revision(self._path(f"{PROJECTS}/{project_id}/{revision}.json"), project_id)
        self.library._candidate(value["paper_id"])
        return value

    def link(self, data):
        value = self._link_value(data)
        identity = "project-link-" + digest(canonical(value))[:20]
        path = self._path(f"{LINKS}/{value['project_id']}/{identity}.json")
        duplicate = path.exists()
        if duplicate:
            value = self._read_link(path)
        else:
            value.update(link_id=identity, created_at=now())
            self.library._write_json(path, value)
        return {**value, "duplicate": duplicate, "path": str(path.relative_to(self.library.vault))}

    def links(self, *, project_id=None, paper_id=None):
        if project_id is not None:
            self.latest(project_id)
            paths = self._path(f"{LINKS}/{project_id}").glob("project-link-*.json")
        else:
            paths = self._path(LINKS).glob("*/project-link-*.json")
        if paper_id is not None:
            identifier(paper_id, ID_PATTERN, "paper_id")
        result = [self._read_link(path) for path in paths]
        return sorted([value for value in result if paper_id is None or value["paper_id"] == paper_id],
                      key=lambda value: (value["created_at"], value["link_id"]), reverse=True)

    def read(self, project_id):
        revisions = self.revisions(project_id)
        if not revisions:
            fail("not_found", "Project is not registered")
        links = self.links(project_id=project_id)
        papers = sorted({value["paper_id"] for value in links})
        return {"project": revisions[0], "revisions": [{"revision_id": value["revision_id"], "created_at": value["created_at"]}
                                                       for value in revisions[:100]],
                "revision_total": len(revisions), "revisions_truncated": len(revisions) > 100,
                "project_links": links[:100], "link_total": len(links), "links_truncated": len(links) > 100,
                "paper_ids": papers[:100], "paper_total": len(papers), "papers_truncated": len(papers) > 100,
                "untrusted_content": True}
