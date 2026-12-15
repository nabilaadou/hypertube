import pytest

from app.bencode.decoder import BencodeError, Decoder


@pytest.mark.parametrize(("encoded", "expected"), [
    (b"5:hello", b"hello"),
    (b"i-42e", -42),
    (b"l5:helloi42ee", [b"hello", 42]),
    (b"d4:name5:a.txte", {b"name": b"a.txt"}),
    (b"0:", b""),
])
def test_valid_values(encoded, expected):
    assert Decoder(encoded).decode() == expected


@pytest.mark.parametrize("encoded", [
    b"i03e", b"i-0e", b"ie", b"i+1e", b"i1", b"01:a", b"5:abc",
    b"l1:a", b"d1:ai1e1:ai2ee", b"d1:bi1e1:ai2ee", b"di1ei2ee",
    b"d1:ae", b"i1ejunk", b"x", b"",
])
def test_invalid_values(encoded):
    with pytest.raises(BencodeError):
        Decoder(encoded).decode()


def test_depth_limit():
    with pytest.raises(BencodeError):
        Decoder(b"llll0:eeee", max_depth=2).decode()


def test_records_only_root_info_value():
    data = b"d4:infod4:name1:aee"
    decoder = Decoder(data)
    decoder.decode()
    start, end = decoder.info_span
    assert data[start:end] == b"d4:name1:ae"
