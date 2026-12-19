"""Validation and identification of single-file BitTorrent v1 metadata."""

import hashlib
from dataclasses import dataclass
from typing import Optional, Tuple

from app.bencode.decoder import BencodeError, Decoder


class MetadataError(ValueError):
    pass


@dataclass(frozen=True)
class TorrentMetadata:
    name: str
    length: int
    piece_length: int
    piece_count: int
    info_hash: str
    announce: Optional[str]
    piece_hashes: Tuple[bytes, ...]


def parse_metadata(data: bytes) -> TorrentMetadata:
    decoder = Decoder(data)
    try:
        document = decoder.decode()
    except BencodeError as exc:
        raise MetadataError(str(exc)) from exc
    if not isinstance(document, dict) or not isinstance(document.get(b"info"), dict) or decoder.info_span is None:
        raise MetadataError("Torrent must contain an info dictionary")
    info = document[b"info"]
    if b"files" in info or b"file tree" in info or b"meta version" in info:
        raise MetadataError("Only single-file BitTorrent v1 torrents are supported")
    name = info.get(b"name")
    length = info.get(b"length")
    piece_length = info.get(b"piece length")
    pieces = info.get(b"pieces")
    if not isinstance(name, bytes) or not name:
        raise MetadataError("A nonempty file name is required")
    try:
        decoded_name = name.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise MetadataError("File name must be UTF-8") from exc
    if decoded_name in (".", "..") or any(c in decoded_name for c in ("/", "\\", "\x00")):
        raise MetadataError("Invalid file name")
    if not isinstance(length, int) or length < 0:
        raise MetadataError("File length must be a nonnegative integer")
    if not isinstance(piece_length, int) or piece_length <= 0:
        raise MetadataError("Piece length must be a positive integer")
    if not isinstance(pieces, bytes):
        raise MetadataError("Piece hashes must be bytes")
    count = (length + piece_length - 1) // piece_length
    if len(pieces) != count * 20:
        raise MetadataError("Piece hash count does not match file length")
    announce = document.get(b"announce")
    if announce is not None:
        if not isinstance(announce, bytes):
            raise MetadataError("Tracker address must be a byte string")
        try:
            announce = announce.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise MetadataError("Tracker address must be UTF-8") from exc
    start, end = decoder.info_span
    return TorrentMetadata(decoded_name, length, piece_length, count, hashlib.sha1(data[start:end]).hexdigest(), announce, tuple(pieces[i:i + 20] for i in range(0, len(pieces), 20)))
