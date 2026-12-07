import os
import sys
from pathlib import Path

repo_root = Path(__file__).resolve().parent
backend_dir = repo_root / "backend"
os.chdir(str(backend_dir))
sys.path.insert(0, str(backend_dir))

import uvicorn
from app.core.config import get_settings

if __name__ == "__main__":
    cfg = get_settings()
    uvicorn.run("app.main:app", host=cfg.host, port=cfg.port, reload=False)
