"""Stream the old local records once, without writing to the SQLite database."""

import json
import sqlite3
import sys
from pathlib import Path

from cryptography.fernet import Fernet


def export(folder: Path) -> None:
    source = (folder / "voiceguard.db").as_uri() + "?mode=ro"
    connection = sqlite3.connect(source, uri=True)
    connection.row_factory = sqlite3.Row
    for table, target in (
        ("users", "users"),
        ("family_groups", "families"),
        ("audio_analyses", "analyses"),
        ("incident_reports", "incidents"),
    ):
        for row in connection.execute(f"SELECT * FROM {table}"):
            record = dict(row)
            record["_id"] = record.pop("id")
            if target == "families":
                memberships = connection.execute(
                    "SELECT user_id FROM family_members WHERE group_id=?", (row["id"],)
                )
                record["members"] = [member[0] for member in memberships]
                cipher = Fernet((folder / "family.key").read_bytes())
                record["word"] = cipher.decrypt(record.pop("encrypted_word").encode()).decode()
            print(json.dumps([target, record], ensure_ascii=True))
    connection.close()


if __name__ == "__main__":
    export(Path(sys.argv[1]))
