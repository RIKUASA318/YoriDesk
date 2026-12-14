"""Mac controller fixture. Observe only test colors in RAM. No stored screen images."""

from media import expect, field, receive, send, summary, unpack
import time, select
import base64, contextlib, socket, subprocess, sys, ctypes as c
import mss

clock = time.perf_counter


class Point(c.Structure):
    _fields_ = [("x", c.c_double), ("y", c.c_double)]


core = c.CDLL("/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics")
cf = c.CDLL("/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation")
core.CGEventCreateMouseEvent.argtypes = [c.c_void_p, c.c_uint32, Point, c.c_uint32]
core.CGEventCreateMouseEvent.restype = c.c_void_p
core.CGEventPost.argtypes = [c.c_uint32, c.c_void_p]
cf.CFRelease.argtypes = [c.c_void_p]


def mouse(kind, x, y):
    ev = core.CGEventCreateMouseEvent(None, kind, Point(x, y), 0)
    core.CGEventPost(0, ev)
    cf.CFRelease(ev)


def classify(pixel):
    r, g, b = pixel[:3]
    if b > 180 and r < 65 and g < 65:
        return 0
    if r > 180 and g < 65 and b < 65:
        return 1
    return None


def pixel(s, x, y):
    p = s.grab((x, y, x + 4, y + 4))
    return classify(p.pixel(1, 1))


def locate(s):
    m = s.monitors[1]
    im = s.grab(m)
    w = m["width"]
    h = m["height"]
    for dx, dy in [(0, 0), (0, 90), (-100, 0), (-120, 100), (140, 40), (0, -100)]:
        x, y = w // 2 + dx, h // 2 + dy
        if all(
            classify(im.pixel((x + a) * im.width // w, (y + b) * im.height // h)) == 0
            for a, b in [(0, 0), (-65, 0), (65, 0), (0, -45), (0, 45)]
        ):
            return x, y


frames = [
    base64.b64decode(
        "gkmDQgBP8Cz2ADgkHBhKGABAYgzD+jr6R2jr6QC5o/0qAAAAABxnDlWX+bZxFjrKYKqUwVUlgqpLBVKV6pQEEEIAAAAAHGcOVZf5tnEWOspgqpTBVSWCqksFUpXqlAQQQgAAAAAcZw5Vl/m2cRY6ymCqlMFVJYKqSwVSleqUBBBCAGcOVZf5tnEWOspgqpTBVSWCqksFUpXqlAQQQgA="
    ),
    base64.b64decode(
        "gkmDQgBP8Cz2ADgkHBhKGABAYgzD+jr6R2jr6QC5o/0qAAAAAB1sT5Z+MwP7kAZKkk9TJVymSrlMFVKYKqSpwggggAAAAB1sT5Z+MwP7kAZKkk9TJVymSrlMFVKYKqSpwggggAAAAB1sT5Z+MwP7kAZKkk9TJVymSrlMFVKYKqSpwggggGxPln4zA/uQBkqST1MlXKZKuUwVUpgqpKnCCCCA"
    ),
]


@contextlib.contextmanager
def launch(binary):
    def start(*args):
        return subprocess.Popen(
            [binary, *args], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
        )

    main = start()
    try:
        time.sleep(7)
        assert main.poll() is None
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            listener.listen(1)
            listener.settimeout(30)
            destination = "127.0.0.1:" + str(listener.getsockname()[1])
            secondary = start("--connect", destination, "--request-approval")
            try:
                peer, addr = listener.accept()
                with peer:
                    assert addr[0] == "127.0.0.1"
                    peer.settimeout(10)
                    yield peer
                time.sleep(2)
                assert main.poll() is None
            finally:
                if secondary.poll() is None:
                    secondary.terminate()
    finally:
        if main.poll() is None:
            main.terminate()


with launch(sys.argv[1]) as client:
    print("Installed client reached local test fixture.")
    send(client, field(9, field(1, b"sample") + field(2, b"local")))
    expect(client, b"\x3a")
    print("Client requested session approval.")
    display = field(3, 1280) + field(4, 720) + field(5, b"Mock") + field(6, 1)
    info = (
        field(1, b"CI")
        + field(2, b"Fixture")
        + field(3, b"Windows")
        + field(4, display)
        + field(7, b"1.8.8")
    )
    send(client, field(8, field(2, info)))
    client.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
    origin = clock()

    def video(index):
        f = (
            field(1, frames[index])
            + field(2, 1)
            + field(3, 1 + int(1000 * (clock() - origin)))
        )
        send(client, field(6, field(6, field(1, f))))

    with mss.mss() as s:
        print("Mac display", s.monitors[1]["width"], s.monitors[1]["height"])
        for i in range(28):
            video(0)
            time.sleep(0.18)
            center = locate(s)
            if i > 6 and center:
                break
        assert center, "Reference blue image did not render"
        x, y = center
        print("Test video visible")
        mouse(5, x, y)
        time.sleep(0.3)
        client.settimeout(2)
        # Drain any previous input events before starting the click test.
        while select.select([client], [], [], 0)[0]:
            receive(client)

        def click(i, delay):
            assert pixel(s, x - 38, y) == i % 2
            start = clock()
            mouse(1, x, y)
            mouse(2, x, y)
            while clock() - start < 2:
                msg = unpack(receive(client))
                if 10 in msg and unpack(msg[10]).get(1, 0) & 7 == 1:
                    break
            else:
                raise AssertionError("Mouse down not observed")
            arrival = clock()
            deadline = arrival + delay / 1000
            while clock() < deadline:
                select.select([], [], [], min(0.003, max(0.0, deadline - clock())))
            sent = clock()
            video(1 - i % 2)
            while clock() - sent < 2:
                if pixel(s, x - 38, y) == 1 - i % 2:
                    end = clock()
                    return [
                        (arrival - start) * 1000,
                        (sent - arrival) * 1000,
                        (end - sent) * 1000,
                        (end - start) * 1000,
                    ]
                time.sleep(0.001)
            raise AssertionError("Test color change not observed")

        for delay in [0, 50, 150]:
            results = []
            for i in range(34):
                time.sleep(0.31)
                timings = click(i, delay)
                if i >= 4:
                    results.append(timings)
            for label, values in zip(
                (
                    "event-to-fixture",
                    "actual-added-time",
                    "video-to-observed-color",
                    "click-to-observed-color",
                ),
                zip(*results),
            ):
                summary("Mac VP9 fixture +%d ms " % delay + label, values)
