from urllib.parse import unquote_to_bytes, urlsplit
from urllib.error import URLError

import pytest

from app.trackers.http import Peer, TrackerError, announce, parse_response


def test_compact_response():
    response = parse_response(b"d8:intervali1800e5:peers6:\x7f\x00\x00\x01\xc8\xd5e")
    assert response.interval == 1800
    assert response.peers == [Peer("127.0.0.1", 51413)]


def test_dictionary_response():
    response = parse_response(b"d8:intervali60e5:peersld2:ip9:127.0.0.14:porti6881eeee")
    assert response.peers == [Peer("127.0.0.1", 6881)]


@pytest.mark.parametrize("body", [
    b"not bencode",
    b"d14:failure reason11:unavailablee",
    b"d8:intervali0e5:peers0:e",
    b"d8:intervali60e5:peers5:abcdee",
    b"d8:intervali60e5:peers6:\x7f\x00\x00\x01\x00\x00e",
    b"d8:intervali60ee",
])
def test_rejects_invalid_or_failed_responses(body):
    with pytest.raises(TrackerError):
        parse_response(body)


def test_announce_encodes_binary_identifiers_and_preserves_query(monkeypatch):
    captured = {}

    class Response:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def read(self, limit):
            return b"d8:intervali60e5:peers0:e"

    class Opener:
        def open(self, request, timeout):
            captured["url"] = request.full_url
            captured["timeout"] = timeout
            return Response()

    monkeypatch.setattr("app.trackers.http.build_opener", lambda *args: Opener())
    info_hash = bytes(range(20))
    peer_id = b"-HT0001-" + bytes(range(12))
    response = announce("http://tracker:6969/announce?passkey=example", info_hash, peer_id, 6881, 42)
    query = dict(part.split("=", 1) for part in urlsplit(captured["url"]).query.split("&"))
    assert unquote_to_bytes(query["info_hash"]) == info_hash
    assert unquote_to_bytes(query["peer_id"]) == peer_id
    assert query["passkey"] == "example"
    assert query["left"] == "42"
    assert query["event"] == "started"
    assert query["compact"] == "1"
    assert response.peers == []


def test_network_errors_become_tracker_errors(monkeypatch):
    class Opener:
        def open(self, request, timeout):
            raise URLError("unreachable")
    monkeypatch.setattr("app.trackers.http.build_opener", lambda *args: Opener())
    with pytest.raises(TrackerError, match="Tracker request failed"):
        announce("http://tracker/announce", b"a" * 20, b"b" * 20, 6881, 1)


@pytest.mark.parametrize("url", ["udp://tracker:80/announce", "http://user:pass@tracker/announce", "http://tracker/announce#fragment"])
def test_rejects_unsupported_urls(url):
    with pytest.raises(TrackerError):
        announce(url, b"a" * 20, b"b" * 20, 6881, 1)
