from fastapi.testclient import TestClient

from app.main import app
from test_metadata import TORRENT

client = TestClient(app)


def test_health():
    assert client.get("/health").json() == {"status": "ok"}


def test_metadata_endpoint():
    response = client.post("/torrents/metadata", content=TORRENT, headers={"content-type": "application/x-bittorrent"})
    assert response.status_code == 200
    assert response.json()["info_hash"] == "de3edc1dfa1958affac1dbdc8f34d4d6dac43f00"


def test_invalid_and_oversized_torrents():
    assert client.post("/torrents/metadata", content=b"invalid").status_code == 422
    assert client.post("/torrents/metadata", content=b"a" * (2 * 1024 * 1024 + 1)).status_code == 413
