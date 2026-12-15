"""Strict bencode decoding with byte offsets for torrent info-hashing."""


class BencodeError(ValueError):
    pass


class Decoder:
    def __init__(self, data: bytes, max_depth: int = 64):
        self.data = data
        self.position = 0
        self.max_depth = max_depth
        self.info_span = None

    def decode(self):
        value = self._value(0, root=True)
        if self.position != len(self.data):
            raise BencodeError("Trailing data after bencoded value")
        return value

    def _value(self, depth, root=False):
        if depth > self.max_depth or self.position >= len(self.data):
            raise BencodeError("Unexpected end of input or nesting limit exceeded")
        marker = self.data[self.position:self.position + 1]
        if b"0" <= marker <= b"9":
            return self._bytes()
        if marker == b"i":
            return self._integer()
        if marker == b"l":
            self.position += 1
            values = []
            while not self._end():
                values.append(self._value(depth + 1))
            self.position += 1
            return values
        if marker == b"d":
            self.position += 1
            values = {}
            previous = None
            while not self._end():
                key = self._value(depth + 1)
                if not isinstance(key, bytes):
                    raise BencodeError("Dictionary keys must be byte strings")
                if previous is not None and key <= previous:
                    raise BencodeError("Dictionary keys must be unique and sorted")
                previous = key
                start = self.position
                values[key] = self._value(depth + 1)
                if root and key == b"info":
                    self.info_span = (start, self.position)
            self.position += 1
            return values
        raise BencodeError("Invalid bencode marker")

    def _end(self):
        if self.position >= len(self.data):
            raise BencodeError("Unterminated container")
        return self.data[self.position:self.position + 1] == b"e"

    def _bytes(self):
        colon = self.data.find(b":", self.position)
        if colon == -1:
            raise BencodeError("Missing byte string separator")
        length = self.data[self.position:colon]
        if not length.isdigit() or (len(length) > 1 and length.startswith(b"0")):
            raise BencodeError("Invalid byte string length")
        # Avoid converting arbitrarily large numbers before checking bounds.
        if len(length) > 20:
            raise BencodeError("Byte string length is too large")
        start = colon + 1
        end = start + int(length)
        if end > len(self.data):
            raise BencodeError("Truncated byte string")
        self.position = end
        return self.data[start:end]

    def _integer(self):
        end = self.data.find(b"e", self.position + 1)
        if end == -1:
            raise BencodeError("Unterminated integer")
        number = self.data[self.position + 1:end]
        digits = number[1:] if number.startswith(b"-") else number
        if not digits or not digits.isdigit() or (len(digits) > 1 and digits.startswith(b"0")) or number == b"-0":
            raise BencodeError("Invalid integer")
        if len(digits) > 100:
            raise BencodeError("Integer is too large")
        self.position = end + 1
        return int(number)
