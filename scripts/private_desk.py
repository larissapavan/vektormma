"""Isolated editorial console. Run on a trusted workstation, never mount on the public API."""

import json
import os
import secrets
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from threading import Lock
from typing import Annotated
from unittest.mock import patch

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import HTMLResponse
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from scripts import editorial

ROOT = editorial.ROOT
guard = Lock()
basic = HTTPBasic()


def authenticate(credentials: Annotated[HTTPBasicCredentials, Depends(basic)]):
    key = os.environ.get("VEKTOR_DESK_KEY", "")
    if (
        len(key) < 32
        or credentials.username != "editor"
        or not secrets.compare_digest(credentials.password.encode(), key.encode())
    ):
        raise HTTPException(
            401, "Acesso restrito", headers={"WWW-Authenticate": "Basic"}
        )


app = FastAPI(
    openapi_url=None,
    docs_url=None,
    redoc_url=None,
    dependencies=[Depends(authenticate)],
)


@app.middleware("http")
async def security(request: Request, call_next):
    if request.method == "POST" and (
        request.headers.get("x-desk") != "1"
        or request.headers.get("sec-fetch-site", "same-origin") != "same-origin"
    ):
        return Response(status_code=403)
    response = await call_next(request)
    response.headers.update(
        {
            "Cache-Control": "no-store",
            "X-Frame-Options": "DENY",
            "Content-Security-Policy": "default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
        }
    )
    return response


@app.get("/", response_class=HTMLResponse)
def home():
    return Path(__file__).with_name("private_desk.html").read_text()


@app.get("/history")
def history():
    with guard:
        return {
            "mode": "publicação" if publish_enabled() else "local",
            "entries": [
                {k: v for k, v in x.items() if k != "patches"}
                for x in reversed(editorial.history())
            ],
        }


def publish_enabled():
    return os.environ.get("VEKTOR_DESK_PUBLISH") == "1"


def preview(values):
    with tempfile.TemporaryDirectory() as folder:
        raw = Path(folder) / "raw"
        shutil.copytree(editorial.RAW, raw)
        with patch.object(editorial, "RAW", raw):
            editorial.edit(values, "editor", secrets.token_hex(8))
            return editorial.history()[-1]["patches"]


@app.post("/edit")
def edit(values: dict[str, str]):
    commit = values.pop("confirm", "") == "yes"
    if set(values) - {
        "org",
        "day",
        "event",
        "athlete",
        "opponent",
        "action",
        "source",
        "value",
    }:
        raise HTTPException(400, "Campos desconhecidos")
    with guard:
        try:
            changes = preview(values)
            if not commit:
                return {"preview": changes}
            if publish_enabled():
                subprocess.run(
                    [
                        "gh",
                        "workflow",
                        "run",
                        "update-data.yml",
                        "--repo",
                        "larissapavan/vektormma",
                        "--ref",
                        "main",
                        "--json",
                    ],
                    input=json.dumps(values),
                    text=True,
                    check=True,
                    timeout=40,
                    cwd=ROOT,
                )
                return {
                    "status": "Enviado para validação e publicação. Aguarde a conclusão antes de outra edição."
                }
            uid = secrets.token_hex(8)
            editorial.edit(values, "editor", uid)
            return {"status": "Alteração local registrada · " + uid}
        except (KeyError, ValueError, IndexError) as exc:
            raise HTTPException(422, str(exc)) from exc
        except subprocess.SubprocessError as exc:
            raise HTTPException(
                503, "Confira a execução antes de tentar novamente."
            ) from exc


@app.post("/audit")
def audit():
    with guard, tempfile.TemporaryDirectory() as folder:
        # Run the same checks as scheduled updates on a private snapshot.
        base = Path(folder)
        shutil.copytree(editorial.RAW, base / "raw")
        public = base / "public"
        public.mkdir()
        for file in ("mma-updates.json", "profiles.json"):
            shutil.copy(ROOT / "frontend/public" / file, public / file)
        subprocess.run(
            [
                sys.executable,
                "-c",
                """
from scripts import mma_updates as m
from pathlib import Path
from datetime import date
import os
base=Path(os.environ["RUNNER_TEMP"])
m.RAW=base/"raw"
m.PUBLIC=base/"public"
m.generate(date.today().isoformat(),m.ROOT/"frontend/public")
""",
            ],
            cwd=ROOT,
            env={**os.environ, "RUNNER_TEMP": folder, "GITHUB_STEP_SUMMARY": ""},
            check=True,
            timeout=120,
        )
        return json.loads((base / "mma-review.json").read_text())


@app.get("/operations")
def operations():
    """Read-only production checks. Never forward editor credentials."""
    from scripts.check_site import fetch

    summary = {}
    for route, fields in (
        ("health", ("status", "model_loaded", "fighters_loaded", "fights_tracked")),
        ("monitor", ("requests", "server_errors", "client_errors", "p95_ms")),
        ("data-info", ("last_updated",)),
    ):
        status, body = fetch("https://www.vektormma.com/api/" + route, attempts=1)
        try:
            values = json.loads(body) if status == 200 else {}
        except ValueError:
            values = {}
        summary[route] = {k: values.get(k) for k in fields} if isinstance(values, dict) else {}
    return summary


if __name__ == "__main__":
    import uvicorn

    if len(os.environ.get("VEKTOR_DESK_KEY", "")) < 32:
        raise SystemExit(
            "Defina VEKTOR_DESK_KEY com pelo menos 32 caracteres aleatórios."
        )
    uvicorn.run(app, host="127.0.0.1", port=8787, access_log=False)
