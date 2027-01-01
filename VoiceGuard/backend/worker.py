"""Run one local inference at a time over the server's private binary pipes."""

import json
import sys
from dataclasses import asdict
from io import BytesIO

from app.audio import MAX_BYTES, analyze


def process() -> None:
    stream = sys.stdin.buffer
    while header := stream.readline(4096):
        name, size = json.loads(header)
        if not 0 <= size <= MAX_BYTES:
            raise ValueError("Invalid frame length")
        data = stream.read(size)
        if len(data) != size:
            break
        try:
            reply = {"result": asdict(analyze(BytesIO(data), name))}
        except ValueError as error:
            reply = {"error": str(error)}
        except Exception:
            reply = {"unavailable": True}
        finally:
            del data
        print(json.dumps(reply, allow_nan=False), flush=True)


if __name__ == "__main__":
    process()
