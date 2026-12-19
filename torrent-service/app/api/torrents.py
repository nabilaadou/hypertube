from dataclasses import asdict

from fastapi import APIRouter, HTTPException, Request

from app.torrents.metadata import MetadataError, parse_metadata

router = APIRouter()
MAX_TORRENT_BYTES = 2 * 1024 * 1024


@router.post("/torrents/metadata")
async def torrent_metadata(request: Request):
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > MAX_TORRENT_BYTES:
            raise HTTPException(status_code=413, detail="Torrent file exceeds 2 MiB")
        data.extend(chunk)
    try:
        metadata = asdict(parse_metadata(bytes(data)))
        metadata.pop("piece_hashes")
        return metadata
    except MetadataError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
