"""Root launcher for scripts/benchmark.py (delegates to backend/scripts/benchmark.py inside API container or local venv)."""
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT / "backend"


def main() -> int:
    if (BACKEND_DIR / "app").exists():
        # Try local backend module if dependencies exist, otherwise run via Docker Compose api container
        try:
            sys.path.insert(0, str(BACKEND_DIR))
            from scripts.benchmark import main as backend_main  # type: ignore

            backend_main()
            return 0
        except ImportError:
            pass

    cmd = ["docker", "compose", "exec", "-T", "api", "python", "-m", "scripts.benchmark", *sys.argv[1:]]
    return subprocess.call(cmd, cwd=str(ROOT), env=os.environ.copy())


if __name__ == "__main__":
    raise SystemExit(main())
