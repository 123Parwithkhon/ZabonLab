import os
import subprocess
import sys

from app.config import BACKEND_DIR


def test_bad_settings_give_readable_message_without_secrets() -> None:
    env = {**os.environ, "SECRET_KEY": "korotkiy-klyuch", "DB_USER": "root", "DB_PASSWORD": "", "PYTHONUTF8": "1"}
    result = subprocess.run(
        [sys.executable, "-c", "import app.config"],
        cwd=BACKEND_DIR, env=env, capture_output=True, encoding="utf-8", check=False,
    )
    assert result.returncode != 0
    assert "SECRET_KEY" in result.stderr and "backend/.env" in result.stderr
    assert "Traceback" not in result.stderr
    assert "korotkiy-klyuch" not in result.stderr
