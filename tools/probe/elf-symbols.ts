import { guard, guardNotNull } from '@mabelguide/sdk';

/** A Linux library's exported functions: where each starts in the file and once loaded. */
export interface ElfLibrary {
    readonly bytes: Buffer;
    /** by name; the libraries read here load at the offsets they have in the file */
    readonly symbols: ReadonlyMap<string, number>;
}

const ELF_MAGIC = 0x7f454c46;
const SECTION_TABLE_AT = 0x28;
const SECTION_SIZE_AT = 0x3a;
const DYNSYM = 11;
const SYMBOL_BYTES = 24;

const u64 = (b: Buffer, at: number): number => Number(b.readBigUInt64LE(at));

export function readElf(bytes: Buffer): ElfLibrary {
    guard(bytes.length > 64 && bytes.readUInt32BE(0) === ELF_MAGIC, 'not an ELF file');
    const table = u64(bytes, SECTION_TABLE_AT);
    const rowBytes = bytes.readUInt16LE(SECTION_SIZE_AT);
    const sections = Array.from({ length: bytes.readUInt16LE(SECTION_SIZE_AT + 2) }, (_, i) => {
        const at = table + i * rowBytes;
        return {
            type: bytes.readUInt32LE(at + 4),
            offset: u64(bytes, at + 24),
            size: u64(bytes, at + 32),
            link: bytes.readUInt32LE(at + 40),
        };
    });
    const symbols = new Map<string, number>();
    const dynamic = sections.find(s => s.type === DYNSYM);
    guardNotNull(dynamic, 'the library exports nothing');
    const names = sections[dynamic.link];
    guardNotNull(names, 'the library names nothing');
    for (let at = dynamic.offset; at < dynamic.offset + dynamic.size; at += SYMBOL_BYTES) {
        const nameAt = names.offset + bytes.readUInt32LE(at);
        /* 0: a function the library calls, not one it has */
        if (bytes.readUInt16LE(at + 6) === 0) continue;
        const name = bytes.toString('latin1', nameAt, bytes.indexOf(0, nameAt));
        symbols.set(name, u64(bytes, at + 8));
    }
    return { bytes, symbols };
}
