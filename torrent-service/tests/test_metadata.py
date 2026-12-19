import hashlib

import pytest

from app.torrents.metadata import MetadataError, parse_metadata


PIECE = hashlib.sha1(b"hello").digest()
INFO = b"d6:lengthi5e4:name5:a.txt12:piece lengthi16384e6:pieces20:" + PIECE + b"e"
TORRENT = b"d8:announce21:http://localhost:80004:info" + INFO + b"e"


def test_known_info_hash_and_fields():
    result = parse_metadata(TORRENT)
    assert result.info_hash == "de3edc1dfa1958affac1dbdc8f34d4d6dac43f00"
    assert (result.name, result.length, result.piece_length, result.piece_count) == ("a.txt", 5, 16384, 1)
    assert result.announce == "http://localhost:8000"
    assert result.piece_hashes == (PIECE,)


def test_tracker_changes_do_not_change_info_hash():
    other = TORRENT.replace(b"http://localhost:8000", b"http://localhost:9000")
    assert parse_metadata(other).info_hash == parse_metadata(TORRENT).info_hash


@pytest.mark.parametrize("torrent", [
    b"i1e",
    b"d4:infoi1ee",
    b"d4:infod5:filesleee",
    b"d4:infod6:lengthi5e4:name5:../xx12:piece lengthi16384e6:pieces20:" + PIECE + b"ee",
    b"d4:infod6:lengthi5e4:name5:a.txt12:piece lengthi0e6:pieces20:" + PIECE + b"ee",
    b"d4:infod6:lengthi5e4:name5:a.txt12:piece lengthi1e6:pieces20:" + PIECE + b"ee",
])
def test_invalid_metadata(torrent):
    with pytest.raises(MetadataError):
        parse_metadata(torrent)
