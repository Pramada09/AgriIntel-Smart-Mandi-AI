from __future__ import annotations
import os
import struct
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VENV = ROOT / ".venv"
PY = VENV / "Scripts" / "python.exe"


def run(command: list[str]) -> None:
    print("\n> " + " ".join(command), flush=True)
    subprocess.check_call(command, cwd=ROOT)


def main() -> int:
    print("=" * 54)
    print("       SMART MANDI - PYTHON 3.14 EDITION")
    print("=" * 54)
    print(f"Detected Python: {sys.version.split()[0]}")
    if sys.version_info[:2] != (3, 14):
        print("ERROR: Start this project with Python 3.14.x.")
        print("Open CMD in this folder and run: python run_smart_mandi.py")
        input("Press Enter to close...")
        return 1
    if struct.calcsize("P") * 8 != 64:
        print("ERROR: 64-bit Python is required for TensorFlow on Windows.")
        input("Press Enter to close...")
        return 1

    if not PY.exists():
        print("Creating the project's private virtual environment...")
        run([sys.executable, "-m", "venv", str(VENV)])

    print("\nInstalling packages. First setup can take several minutes and needs internet.")
    try:
        run([str(PY), "-m", "pip", "install", "--upgrade", "pip"])
        run([str(PY), "-m", "pip", "install", "-r", str(ROOT / "requirements.txt")])
    except subprocess.CalledProcessError as exc:
        print(f"\nPackage setup failed (exit code {exc.returncode}).")
        print("Please send a screenshot of this full window for help.")
        input("Press Enter to close...")
        return exc.returncode or 1

    print("\nStarting Smart Mandi. Keep this window open.")
    print("Open http://127.0.0.1:8000 in Chrome.")
    print("Press CTRL+C to stop the website.\n")
    try:
        subprocess.run([str(PY), "-m", "uvicorn", "backend:app", "--host", "127.0.0.1", "--port", "8000"], cwd=ROOT, check=False)
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
