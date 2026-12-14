"""Measure visual changes only on disposable local CI test targets."""

import time, statistics, math


def summary(label, items):
    xs = sorted(items)
    print(
        label,
        "n",
        len(xs),
        "median %.1f ms  p95 %.1f ms  max %.1f ms"
        % (statistics.median(xs), xs[math.ceil(len(xs) * 0.95) - 1], xs[-1]),
        flush=True,
    )


def unpack(data):
    i = 0

    def integer():
        nonlocal i
        n = shift = 0
        while True:
            b = data[i]
            i += 1
            n |= (b & 127) << shift
            if b < 128:
                return n
            shift += 7

    fields = {}
    while i < len(data):
        key = integer()
        tag = key >> 3
        if key % 8 == 0:
            value = integer()
        else:
            size = {1: 8, 5: 4}.get(key % 8)
            if key % 8 == 2:
                size = integer()
            assert size is not None
            value = data[i : i + size]
            i += size
        fields[tag] = value
    return fields


def varint(n):
    return bytes([n]) if n < 128 else bytes([(n & 127) | 128]) + varint(n >> 7)


def field(index, value):
    if isinstance(value, int):
        return varint(index * 8) + varint(value)
    return varint(index * 8 + 2) + varint(len(value)) + value


def send(peer, data):
    n = len(data)
    extra = 0 if n < 64 else 1
    peer.sendall(((n << 2) | extra).to_bytes(extra + 1, "little") + data)


def receive(peer):
    def read(n):
        buf = b""
        while len(buf) < n:
            chunk = peer.recv(n - len(buf))
            if not chunk:
                raise EOFError("Client closed the test session")
            buf += chunk
        return buf

    head = read(1)
    size = int.from_bytes(head + read(head[0] & 3), "little") >> 2
    assert size <= 6 * 1024 * 1024
    return read(size)


def expect(peer, prefix):
    for _ in range(40):
        if receive(peer).startswith(prefix):
            return
    raise RuntimeError("Expected client response not received")
