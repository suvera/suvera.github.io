// Minimal ZIP writer (stored, not compressed): a starter project is a few KB of
// text, so a compression library is not worth shipping to every visitor.
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
});

function crc32(bytes) {
    let c = 0xffffffff;
    for (const b of bytes) c = TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

/** files: { path: text }; every path is placed below root/. Returns Uint8Array. */
export function zip(files, root, now = new Date()) {
    const enc = new TextEncoder();
    const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const body = [];
    const central = [];
    let offset = 0;
    for (const [path, text] of Object.entries(files)) {
        const name = enc.encode(`${root}/${path}`);
        const data = enc.encode(text);
        // version 2.0, flag 0x800 = UTF-8 names, method 0 = stored
        const common = [[20, 2], [0x800, 2], [0, 2], [time, 2], [date, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]];
        const local = record(0x04034b50, common);
        body.push(local, name, data);
        central.push(record(0x02014b50, [[(3 << 8) | 20, 2], ...common, [0, 2], [0, 2], [0, 2], [(0o100644 << 16) >>> 0, 4], [offset, 4]]), name);
        offset += local.length + name.length + data.length;
    }
    const size = central.reduce((n, p) => n + p.length, 0);
    const count = Object.keys(files).length;
    const end = record(0x06054b50, [[0, 2], [0, 2], [count, 2], [count, 2], [size, 4], [offset, 4], [0, 2]]);
    const out = new Uint8Array(offset + size + end.length);
    let at = 0;
    for (const part of [...body, ...central, end]) {
        out.set(part, at);
        at += part.length;
    }
    return out;
}

function record(signature, fields) {
    const all = [[signature, 4], ...fields];
    const view = new DataView(new ArrayBuffer(all.reduce((n, [, s]) => n + s, 0)));
    let at = 0;
    for (const [value, bytes] of all) {
        if (bytes === 2) view.setUint16(at, value, true);
        else view.setUint32(at, value, true);
        at += bytes;
    }
    return new Uint8Array(view.buffer);
}
