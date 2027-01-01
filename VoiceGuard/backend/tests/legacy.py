"""Create a tiny, fictional pre-upgrade profile for the Jest migration test."""

import sqlite3
import sys
from pathlib import Path

from cryptography.fernet import Fernet

folder = Path(sys.argv[1])
key = Fernet.generate_key()
(folder / "family.key").write_bytes(key)
with sqlite3.connect(folder / "voiceguard.db") as db:
    db.execute("CREATE TABLE users AS SELECT 7 id, 'Demo' name, 'demo@example.com' email, ? password_hash, '' phone", (sys.argv[2],))
    db.execute("CREATE TABLE family_groups AS SELECT 12 id, 7 owner_id, ? encrypted_word", (Fernet(key).encrypt(b"rose garden").decode(),))
    db.execute("CREATE TABLE family_members AS SELECT 7 user_id, 12 group_id")
    db.execute("CREATE TABLE incident_reports AS SELECT 1 id, 7 user_id, 100 paise")
    db.execute("CREATE TABLE audio_analyses AS SELECT 3 id, 7 user_id, 'demo.wav' filename")
