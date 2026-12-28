"""Check actual symbols in both slices of the Universal macOS executable."""

from pathlib import Path
from struct import unpack_from
import sys

TARGET = "_CGDisplayCreateUUIDFromDisplayID"
# LC_LOAD_DYLIB and the weak, re-export, lazy, and upward variants
LOAD_DYLIB = {0xC, 0x80000018, 0x8000001F, 0x20, 0x80000023}


def providers(data):
    magic, arch, _, _, commands = unpack_from("<5I", data)
    if magic != 0xFEEDFACF:
        raise ValueError("Expected a 64-bit Mach-O executable")
    libraries = [None]  # Two-level namespace ordinals are one-based.
    offset = 32
    table = None
    for _ in range(commands):
        kind, size = unpack_from("<II", data, offset)
        if kind in LOAD_DYLIB:
            name = offset + unpack_from("<I", data, offset + 8)[0]
            libraries.append(data[name:data.index(b"\0", name)].decode())
        if kind == 2:  # LC_SYMTAB
            table = unpack_from("<4I", data, offset + 8)
        offset += size
    if table is None:
        raise ValueError("Missing symbol table")
    start, count, strings, _ = table
    for i in range(count):
        index, kind, _, desc = unpack_from("<IBBH", data, start + 16*i)
        if kind != 1:  # N_UNDF | N_EXT
            continue
        name = strings + index
        if data[name:data.index(b"\0", name)].decode() == TARGET:
            yield arch, libraries[desc >> 8]


def verify(path):
    data = Path(path).read_bytes()
    magic, count = unpack_from(">II", data)
    if magic != 0xCAFEBABE or count != 2:
        raise ValueError("Expected a Universal executable with two architectures")
    found = set()
    for i in range(count):
        _, _, offset, size, _ = unpack_from(">5I", data, 8 + 20*i)
        for arch, provider in providers(data[offset:offset+size]):
            cpu = {0x01000007: "x86_64", 0x0100000C: "arm64"}[arch]
            print(f"{cpu}  {TARGET}  {provider}")
            if provider and provider.split("/")[-1] in ("ColorSync", "ApplicationServices"):
                found.add(cpu)
    if found != {"x86_64", "arm64"}:
        raise SystemExit("Incorrect display UUID linkage. Check the Apple SDK and link ColorSync.")


if __name__ == "__main__":
    verify(sys.argv[1])
