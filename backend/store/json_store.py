"""
JSON store with flat-file collections and session-based message storage.

Most collections are stored as a single JSON file containing a list of record
dicts. Messages are stored one-file-per-session under:

    <store_dir>/messages/<user_id>/<session_id>.json

Each session file contains the ordered list of message dicts for that session.
Thread-safe via per-collection locks for concurrent Streamlit sessions.
"""

from __future__ import annotations

import json
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _new_id() -> str:
    return str(uuid.uuid4())


def format_timestamp(ts: str | None) -> str:
    """Format an ISO timestamp string for display."""
    if not ts:
        return "N/A"
    return ts[:16].replace("T", " ")


class JsonStore:
    """
    Simple JSON file-backed store with CRUD operations.

    Data layout:
        <store_dir>/users.json
        <store_dir>/prompt_versions.json
        <store_dir>/sessions.json
        <store_dir>/messages/<user_id>/<session_id>.json
        <store_dir>/feedback.json
        <store_dir>/improvement_jobs.json
    """

    MESSAGE_COLLECTION = "messages"

    def __init__(self, store_dir: str | Path):
        self.store_dir = Path(store_dir)
        self.store_dir.mkdir(parents=True, exist_ok=True)
        self._locks: dict[str, threading.Lock] = {}
        self._global_lock = threading.Lock()

    def _get_lock(self, collection: str) -> threading.Lock:
        with self._global_lock:
            if collection not in self._locks:
                self._locks[collection] = threading.Lock()
            return self._locks[collection]

    def _file_path(self, collection: str) -> Path:
        return self.store_dir / f"{collection}.json"

    def _message_root(self) -> Path:
        return self.store_dir / self.MESSAGE_COLLECTION

    def _message_file_path(self, record: dict) -> Path:
        user_id = record.get("user_id")
        session_id = record.get("session_id")
        if not user_id or not session_id:
            raise ValueError("Message records require user_id and session_id")
        return self._message_root() / str(user_id) / f"{session_id}.json"

    def _write_json(self, path: Path, data: Any) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, default=str, ensure_ascii=False)

    def _load_legacy_messages(self) -> list[dict]:
        legacy_path = self._file_path(self.MESSAGE_COLLECTION)
        if not legacy_path.exists():
            return []

        with open(legacy_path, "r", encoding="utf-8") as f:
            try:
                records = json.load(f)
            except json.JSONDecodeError:
                return []

        sessions = {
            session.get("id"): session.get("user_id")
            for session in self._load("sessions")
        }

        for record in records:
            if not record.get("user_id"):
                record["user_id"] = sessions.get(record.get("session_id"))

        return records

    def _merge_message_record(
        self,
        records_by_id: dict[str, dict],
        ordered_records: list[dict],
        record: dict,
    ) -> None:
        record_id = record.get("id")
        if not record_id:
            return
        if record_id in records_by_id:
            return
        records_by_id[record_id] = record
        ordered_records.append(record)

    def _sort_messages(self, records: list[dict]) -> list[dict]:
        return sorted(records, key=lambda r: (r.get("created_at") is None, r.get("created_at"), r.get("id")))

    def _load_messages_for_session(self, user_id: str, session_id: str) -> list[dict]:
        records_by_id: dict[str, dict] = {}
        ordered_records: list[dict] = []
        session_file = self._message_file_path({"user_id": user_id, "session_id": session_id})

        if session_file.exists():
            with open(session_file, "r", encoding="utf-8") as f:
                try:
                    session_records = json.load(f)
                except json.JSONDecodeError:
                    session_records = []

            if isinstance(session_records, list):
                for record in session_records:
                    self._merge_message_record(records_by_id, ordered_records, record)

        legacy_message_dir = self._message_root() / str(user_id) / str(session_id)
        if legacy_message_dir.exists():
            for path in sorted(legacy_message_dir.glob("*.json")):
                with open(path, "r", encoding="utf-8") as f:
                    try:
                        record = json.load(f)
                    except json.JSONDecodeError:
                        continue
                self._merge_message_record(records_by_id, ordered_records, record)

        for record in self._load_legacy_messages():
            if record.get("user_id") == user_id and record.get("session_id") == session_id:
                self._merge_message_record(records_by_id, ordered_records, record)

        return self._sort_messages(ordered_records)

    def _load_message_records(self) -> list[dict]:
        records_by_id: dict[str, dict] = {}
        ordered_records: list[dict] = []
        message_root = self._message_root()

        if message_root.exists():
            for user_dir in sorted(p for p in message_root.iterdir() if p.is_dir()):
                for path in sorted(user_dir.rglob("*.json")):
                    rel_path = path.relative_to(message_root)
                    with open(path, "r", encoding="utf-8") as f:
                        try:
                            payload = json.load(f)
                        except json.JSONDecodeError:
                            continue

                    if len(rel_path.parts) == 2 and isinstance(payload, list):
                        for record in payload:
                            self._merge_message_record(records_by_id, ordered_records, record)
                    elif len(rel_path.parts) == 3 and isinstance(payload, dict):
                        self._merge_message_record(records_by_id, ordered_records, payload)

        for record in self._load_legacy_messages():
            self._merge_message_record(records_by_id, ordered_records, record)

        return ordered_records

    def _find_message_path(self, record_id: str) -> Path | None:
        record = next((r for r in self._load_message_records() if r.get("id") == record_id), None)
        if not record:
            return None
        return self._message_file_path(record)

    def _write_message_session(self, user_id: str, session_id: str, records: list[dict]) -> None:
        path = self._message_file_path({"user_id": user_id, "session_id": session_id})
        self._write_json(path, self._sort_messages(records))

    def _cleanup_message_session_path(self, user_id: str, session_id: str) -> None:
        session_file = self._message_file_path({"user_id": user_id, "session_id": session_id})
        if session_file.exists():
            session_file.unlink()
        user_dir = session_file.parent
        if user_dir.exists() and not any(user_dir.iterdir()):
            user_dir.rmdir()

    def _load(self, collection: str) -> list[dict]:
        if collection == self.MESSAGE_COLLECTION:
            return self._load_message_records()

        path = self._file_path(collection)
        if not path.exists():
            return []
        with open(path, "r", encoding="utf-8") as f:
            try:
                return json.load(f)
            except json.JSONDecodeError:
                return []

    def _save(self, collection: str, records: list[dict]) -> None:
        if collection == self.MESSAGE_COLLECTION:
            raise NotImplementedError("Messages are stored one-record-per-file")

        path = self._file_path(collection)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(records, f, indent=2, default=str, ensure_ascii=False)

    # ── Read ──────────────────────────────────────────────────

    def all(self, collection: str) -> list[dict]:
        with self._get_lock(collection):
            return self._load(collection)

    def find(
        self,
        collection: str,
        sort_by: str | None = None,
        reverse: bool = False,
        limit: int | None = None,
        **filters: Any,
    ) -> list[dict]:
        with self._get_lock(collection):
            records = self._load(collection)

        result = [
            r for r in records
            if all(r.get(k) == v for k, v in filters.items())
        ]

        if sort_by:
            result.sort(key=lambda r: (r.get(sort_by) is None, r.get(sort_by)), reverse=reverse)

        if limit:
            result = result[:limit]

        return result

    def find_one(self, collection: str, **filters: Any) -> dict | None:
        results = self.find(collection, **filters)
        return results[0] if results else None

    def count(self, collection: str, **filters: Any) -> int:
        return len(self.find(collection, **filters))

    # ── Write ─────────────────────────────────────────────────

    def insert(self, collection: str, record: dict) -> dict:
        with self._get_lock(collection):
            if "id" not in record:
                record["id"] = _new_id()

            if collection == self.MESSAGE_COLLECTION:
                session_records = self._load_messages_for_session(record["user_id"], record["session_id"])
                session_records.append(record)
                self._write_message_session(record["user_id"], record["session_id"], session_records)
                return record

            records = self._load(collection)
            records.append(record)
            self._save(collection, records)
            return record

    def update_one(self, collection: str, record_id: str, **updates: Any) -> dict | None:
        with self._get_lock(collection):
            if collection == self.MESSAGE_COLLECTION:
                existing = next(
                    (record for record in self._load_message_records() if record.get("id") == record_id),
                    None,
                )
                if not existing:
                    return None
                updated = {**existing, **updates}
                old_user_id = existing["user_id"]
                old_session_id = existing["session_id"]
                new_user_id = updated["user_id"]
                new_session_id = updated["session_id"]

                if old_user_id == new_user_id and old_session_id == new_session_id:
                    session_records = self._load_messages_for_session(old_user_id, old_session_id)
                    rewritten = [
                        updated if record.get("id") == record_id else record
                        for record in session_records
                    ]
                    self._write_message_session(old_user_id, old_session_id, rewritten)
                    return updated

                old_session_records = [
                    record
                    for record in self._load_messages_for_session(old_user_id, old_session_id)
                    if record.get("id") != record_id
                ]
                if old_session_records:
                    self._write_message_session(old_user_id, old_session_id, old_session_records)
                else:
                    self._cleanup_message_session_path(old_user_id, old_session_id)

                new_session_records = self._load_messages_for_session(new_user_id, new_session_id)
                new_session_records.append(updated)
                self._write_message_session(new_user_id, new_session_id, new_session_records)
                return updated

            records = self._load(collection)
            for r in records:
                if r["id"] == record_id:
                    r.update(updates)
                    self._save(collection, records)
                    return r
            return None

    def update_many(self, collection: str, filters: dict, updates: dict) -> int:
        with self._get_lock(collection):
            if collection == self.MESSAGE_COLLECTION:
                records = self._load_message_records()
                count = 0
                grouped_records: dict[tuple[str, str], list[dict]] = {}

                existing_session_files = list(self._message_root().glob("*/*.json"))
                for path in existing_session_files:
                    if path.is_file():
                        path.unlink()

                for record in records:
                    if all(record.get(k) == v for k, v in filters.items()):
                        record = {**record, **updates}
                        count += 1
                    grouped_records.setdefault((record["user_id"], record["session_id"]), []).append(record)

                for (user_id, session_id), session_records in grouped_records.items():
                    self._write_message_session(user_id, session_id, session_records)

                for user_dir in self._message_root().glob("*"):
                    if user_dir.is_dir() and not any(user_dir.iterdir()):
                        user_dir.rmdir()

                return count

            records = self._load(collection)
            count = 0
            for r in records:
                if all(r.get(k) == v for k, v in filters.items()):
                    r.update(updates)
                    count += 1
            if count > 0:
                self._save(collection, records)
            return count

    def delete(self, collection: str, record_id: str) -> bool:
        with self._get_lock(collection):
            if collection == self.MESSAGE_COLLECTION:
                existing = next(
                    (record for record in self._load_message_records() if record.get("id") == record_id),
                    None,
                )
                if not existing:
                    return False

                user_id = existing["user_id"]
                session_id = existing["session_id"]
                session_records = [
                    record
                    for record in self._load_messages_for_session(user_id, session_id)
                    if record.get("id") != record_id
                ]
                if session_records:
                    self._write_message_session(user_id, session_id, session_records)
                else:
                    self._cleanup_message_session_path(user_id, session_id)
                return True

            records = self._load(collection)
            new_records = [r for r in records if r["id"] != record_id]
            if len(new_records) < len(records):
                self._save(collection, new_records)
                return True
            return False
