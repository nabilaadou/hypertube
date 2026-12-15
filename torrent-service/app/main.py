from fastapi import FastAPI

from app.api import health, torrents

app = FastAPI(title="Hypertube torrent service")
app.include_router(health.router)
app.include_router(torrents.router)
