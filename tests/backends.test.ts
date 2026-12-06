import { describe, expect, test } from 'vitest';
import { ArrayLinesBackend } from '../backends/arrayLines.js';
import { GapBufferBackend } from '../backends/gapBuffer.js';
import { PieceTableBackend } from '../backends/pieceTable.js';
import type { TextBackend } from '../backends/types.js';

type BackendFactory = (text?: string) => TextBackend;

const implementations: Array<[string, BackendFactory]> = [
    ['array lines', (text = '') => new ArrayLinesBackend(text)],
    ['piece table', (text = '') => new PieceTableBackend(text)],
    ['gap buffer', (text = '') => new GapBufferBackend(text)],
];

describe.each(implementations)('%s backend', (_name, createBackend) => {
    test('inserts text at the beginning and in the middle', () => {
        const backend = createBackend();
        backend.insertText({ line: 0, column: 0 }, 'hello');
        backend.insertText({ line: 0, column: 2 }, 'X');
        expect(backend.text).toBe('heXllo');
    });

    test('inserts a multiline string', () => {
        const backend = createBackend();
        backend.insertText({ line: 0, column: 0 }, 'hello');
        backend.insertText({ line: 0, column: 2 }, ' one\nline ');
        expect(backend.text).toBe('he one\nline llo');
        expect(backend.lineCount).toBe(2);
    });

    test('deletes a range within a line', () => {
        const backend = createBackend('abcdef');
        backend.deleteRange({ line: 0, column: 1 }, { line: 0, column: 4 });
        expect(backend.text).toBe('aef');
    });

    test('deletes across lines', () => {
        const backend = createBackend('one\ntwo\nthree');
        backend.deleteRange({ line: 0, column: 2 }, { line: 2, column: 2 });
        expect(backend.text).toBe('onree');
    });

    test('normalizes reversed delete and range positions', () => {
        const backend = createBackend('abcdef');
        expect(backend.getTextRange({ line: 0, column: 5 }, { line: 0, column: 2 })).toBe('cde');

        backend.deleteRange({ line: 0, column: 5 }, { line: 0, column: 2 });
        expect(backend.text).toBe('abf');
    });

    test('moves and reads cursor positions', () => {
        const backend = createBackend('ab\ncd');
        backend.moveCursor({ line: 1, column: 1 });
        expect(backend.getCursor()).toEqual({ line: 1, column: 1 });
    });

    test('gets lines and line count', () => {
        const backend = createBackend('ab\n\ncd');
        expect(backend.lineCount).toBe(3);
        expect(backend.getLine(0)).toBe('ab');
        expect(backend.getLine(1)).toBe('');
        expect(backend.getLine(2)).toBe('cd');
    });

    test('converts positions and offsets consistently', () => {
        const backend = createBackend('ab\ncd');
        for (const position of [
            { line: 0, column: 0 },
            { line: 0, column: 2 },
            { line: 1, column: 0 },
            { line: 1, column: 2 },
        ]) {
            const offset = backend.positionToOffset(position);
            expect(backend.offsetToPosition(offset)).toEqual(position);
        }
    });

    test('captures and restores mementos', () => {
        const backend = createBackend('before');
        backend.moveCursor({ line: 0, column: 3 });
        const saved = backend.captureMemento();

        backend.insertText({ line: 0, column: 3 }, '-after');
        backend.restoreMemento(saved);

        expect(backend.text).toBe('before');
        expect(backend.getCursor()).toEqual({ line: 0, column: 3 });
    });

    test('rejects out-of-range positions', () => {
        const backend = createBackend('a');
        expect(() => backend.moveCursor({ line: 1, column: 0 })).toThrow(RangeError);
        expect(() => backend.moveCursor({ line: 0, column: 2 })).toThrow(RangeError);
    });

    test('handles empty insertions and deletions', () => {
        const backend = createBackend('text');
        backend.insertText({ line: 0, column: 2 }, '');
        backend.deleteRange({ line: 0, column: 2 }, { line: 0, column: 2 });
        expect(backend.text).toBe('text');
    });

    test('handles empty documents and newline boundaries', () => {
        const backend = createBackend('');

        expect(backend.text).toBe('');
        expect(backend.length).toBe(0);
        expect(backend.lineCount).toBe(1);
        expect(backend.getLine(0)).toBe('');
        expect(backend.offsetToPosition(0)).toEqual({ line: 0, column: 0 });
        expect(backend.positionToOffset({ line: 0, column: 0 })).toBe(0);

        backend.insertText({ line: 0, column: 0 }, 'a\n');
        expect(backend.text).toBe('a\n');
        expect(backend.lineCount).toBe(2);
        expect(backend.offsetToPosition(1)).toEqual({ line: 0, column: 1 });
        expect(backend.offsetToPosition(2)).toEqual({ line: 1, column: 0 });
    });

    test('preserves text and cursor through snapshot mutations', () => {
        const backend = createBackend('one\ntwo');
        backend.moveCursor({ line: 1, column: 1 });
        const saved = backend.captureMemento();

        backend.insertText({ line: 1, column: 1 }, 'X');
        backend.deleteRange({ line: 0, column: 0 }, { line: 0, column: 3 });
        backend.moveCursor({ line: 0, column: 0 });
        backend.restoreMemento(saved);

        expect(backend.text).toBe('one\ntwo');
        expect(backend.getCursor()).toEqual({ line: 1, column: 1 });
    });

    test('supports large paste-like insertions and deletes them exactly', () => {
        const backend = createBackend('before after');
        const inserted = 'x'.repeat(1000) + '\ny';
        backend.insertText({ line: 0, column: 7 }, inserted);

        expect(backend.text).toBe(`before ${inserted}after`);
        expect(backend.getCursor()).toEqual({ line: 1, column: 1 });

        backend.deleteRange(
            { line: 0, column: 7 },
            { line: 1, column: 1 },
        );
        expect(backend.text).toBe('before after');
    });
});
