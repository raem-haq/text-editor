import { describe, expect, test } from 'vitest';
import { ArrayLinesBackend } from '../backends/arrayLines.js';
import { PieceTableBackend } from '../backends/pieceTable.js';
import { GapBufferBackend } from '../backends/gapBuffer.js';
import type { TextBackend } from '../backends/types.js';
import { Editor } from '../editor/editor.js';
import { EditorHistory } from '../history/history.js';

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
});

describe.each(implementations)('%s editor', (_name, createBackend) => {
    test('insert text at the cursor', () => {
        const editor = new Editor(createBackend('hello'));
        editor.setCursor({ line: 0, column: 2 });
        editor.apply({ type: 'insert', text: 'Xylo\nphone' });

        expect(editor.text).toBe('heXylo\nphonello');
        expect(editor.cursor).toEqual({ line: 1, column: 5 });
    });

    test('handles enter', () => {
        const editor = new Editor(createBackend('hello'));
        editor.setCursor({ line: 0, column: 2 });
        editor.apply({ type: 'enter' });

        expect(editor.text).toBe('he\nllo');
        expect(editor.cursor).toEqual({ line: 1, column: 0 });
    });

    test('inserts text at the cursor and reports a structural change', () => {
        const editor = new Editor(createBackend('one'));
        editor.setCursor({ line: 0, column: 1 });
        const change = editor.apply({ type: 'insert', text: 'A\nB' });

        expect(editor.text).toBe('oA\nBne');
        expect(editor.cursor).toEqual({ line: 1, column: 1 });
        expect(change).toEqual({
            startLine: 0,
            removeLineCount: 0,
            insertLineCount: 1,
            endLine: 1,
        });
    });

    describe('editor history', () => {
        test('undo and redo restore document text and selection', () => {
            const editor = new Editor(new ArrayLinesBackend('hello'));
            const history = new EditorHistory();

            editor.setCursor({ line: 0, column: 5 });
            const insert = { type: 'insert', text: '!' } as const;
            history.record(editor, insert);
            editor.apply(insert);

            expect(editor.text).toBe('hello!');
            expect(history.undo(editor)).toBe(true);
            expect(editor.text).toBe('hello');
            expect(history.redo(editor)).toBe(true);
            expect(editor.text).toBe('hello!');
        });

        test('undo has no effect when the stack is empty', () => {
            const editor = new Editor(new ArrayLinesBackend('text'));
            const history = new EditorHistory();

            expect(history.undo(editor)).toBe(false);
            expect(editor.text).toBe('text');
        });

        test('redo is cleared after a new edit', () => {
            const editor = new Editor(new ArrayLinesBackend('a'));
            const history = new EditorHistory();
            editor.setCursor({ line: 0, column: 1 });

            const first = { type: 'insert', text: 'b' } as const;
            history.record(editor, first);
            editor.apply(first);
            history.undo(editor);
            editor.setCursor({ line: 0, column: 1 });

            const second = { type: 'insert', text: 'c' } as const;
            history.record(editor, second);
            editor.apply(second);

            expect(history.redo(editor)).toBe(false);
            expect(editor.text).toBe('ac');
        });

        test('limits undo history to the configured maximum', () => {
            const editor = new Editor(new ArrayLinesBackend());
            const history = new EditorHistory(2);

            const actions = [{ type: 'enter' }, { type: 'tab' }, { type: 'enter' }] as const;
            for (const action of actions) {
                history.record(editor, action);
                editor.apply(action);
            }

            expect(history.undoStack).toHaveLength(2);
            expect(history.undo(editor)).toBe(true);
            expect(history.undo(editor)).toBe(true);
            expect(history.undo(editor)).toBe(false);
        });

        test('rejects invalid history limits', () => {
            expect(() => new EditorHistory(0)).toThrow(RangeError);
            expect(() => new EditorHistory(1.5)).toThrow(RangeError);
        });

        test('does not record cursor-only or empty actions', () => {
            const editor = new Editor(new ArrayLinesBackend('text'));
            const history = new EditorHistory();

            history.record(editor, { type: 'move', key: 'ArrowLeft', shift: false });
            history.record(editor, { type: 'insert', text: '' });
            history.record(editor, { type: 'backspace' });

            expect(history.undoStack).toHaveLength(0);
        });
    });

    test('paste replaces the selected range', () => {
        const editor = new Editor(createBackend('abcdef'));
        editor.setSelection({ line: 0, column: 1 }, { line: 0, column: 4 });
        editor.apply({ type: 'paste', text: 'XY' });

        expect(editor.text).toBe('aXYef');
        expect(editor.cursor).toEqual({ line: 0, column: 3 });
        expect(editor.getSelection()).toBeNull();
    });

    test('normalizes a reversed selection for insertion', () => {
        const editor = new Editor(createBackend('abcdef'));
        editor.setSelection({ line: 0, column: 5 }, { line: 0, column: 2 });
        expect(editor.copyText()).toBe('cde');
        editor.apply({ type: 'insert', text: '-' });

        expect(editor.text).toBe('ab-f');
        expect(editor.cursor).toEqual({ line: 0, column: 3 });
    });

    test('setting the cursor clears an existing selection', () => {
        const editor = new Editor(createBackend('abcdef'));
        editor.setSelection({ line: 0, column: 1 }, { line: 0, column: 4 });
        editor.setCursor({ line: 0, column: 6 });

        expect(editor.getSelection()).toBeNull();
        expect(editor.cursor).toEqual({ line: 0, column: 6 });
    });

    test('copy returns an empty string without a selection', () => {
        const editor = new Editor(createBackend('hello'));
        expect(editor.copyText()).toBe('');
    });

    test('cuts a selection and leaves the cursor at its start', () => {
        const editor = new Editor(createBackend('one\ntwo\nthree'));
        editor.setSelection({ line: 0, column: 2 }, { line: 2, column: 2 });
        const change = editor.apply({ type: 'cut' });

        expect(editor.text).toBe('onree');
        expect(editor.cursor).toEqual({ line: 0, column: 2 });
        expect(editor.getSelection()).toBeNull();
        expect(change).toEqual({
            startLine: 0,
            removeLineCount: 2,
            insertLineCount: 0,
            endLine: 0,
        });
    });

    test('backspace deletes the character before the cursor', () => {
        const editor = new Editor(createBackend('abc'));
        editor.setCursor({ line: 0, column: 2 });
        editor.apply({ type: 'backspace' });

        expect(editor.text).toBe('ac');
        expect(editor.cursor).toEqual({ line: 0, column: 1 });
    });

    test('backspace joins lines at the start of a line', () => {
        const editor = new Editor(createBackend('one\ntwo'));
        editor.setCursor({ line: 1, column: 0 });
        const change = editor.apply({ type: 'backspace' });

        expect(editor.text).toBe('onetwo');
        expect(editor.cursor).toEqual({ line: 0, column: 3 });
        expect(change).toEqual({
            startLine: 0,
            removeLineCount: 1,
            insertLineCount: 0,
            endLine: 0,
        });
    });

    test('backspace at the start of the document is a no-op', () => {
        const editor = new Editor(createBackend('hello'));
        expect(editor.setCursor({line: 0, column: 0}));
        const change = editor.apply({ type: 'backspace' });

        expect(editor.text).toBe('hello');
        expect(change).toEqual({
            startLine: 0,
            removeLineCount: 0,
            insertLineCount: 0,
            endLine: 0,
        });
    });

    test('backspace deletes a selection even when the selection is reversed', () => {
        const editor = new Editor(createBackend('abcdef'));
        editor.setSelection({ line: 0, column: 5 }, { line: 0, column: 2 });
        editor.apply({ type: 'backspace' });

        expect(editor.text).toBe('abf');
        expect(editor.cursor).toEqual({ line: 0, column: 2 });
        expect(editor.getSelection()).toBeNull();
    });

    test('left and right movement cross line boundaries', () => {
        const editor = new Editor(createBackend('ab\ncd'));
        editor.setCursor({ line: 1, column: 0 });
        editor.apply({ type: 'move', key: 'ArrowLeft', shift: false });
        expect(editor.cursor).toEqual({ line: 0, column: 2 });
        editor.apply({ type: 'move', key: 'ArrowRight', shift: false });
        expect(editor.cursor).toEqual({ line: 1, column: 0 });
    });

    test('shift movement creates and extends selections', () => {
        const editor = new Editor(createBackend('abcd'));
        editor.setCursor({ line: 0, column: 1 });
        editor.apply({ type: 'move', key: 'ArrowRight', shift: true });
        editor.apply({ type: 'move', key: 'ArrowRight', shift: true });

        expect(editor.cursor).toEqual({ line: 0, column: 3 });
        expect(editor.copyText()).toBe('bc');
        expect(editor.getSelection()).toEqual({
            anchor: { line: 0, column: 1 },
            focus: { line: 0, column: 3 },
        });
    });

    test('a subsequent non-shift move clears a selection', () => {
        const editor = new Editor(createBackend('abcd'));
        editor.setSelection({ line: 0, column: 1 }, { line: 0, column: 3 });
        editor.apply({ type: 'move', key: 'ArrowRight', shift: false });

        expect(editor.cursor).toEqual({ line: 0, column: 4 });
        expect(editor.getSelection()).toBeNull();
    });

    test('vertical movement preserves the preferred column', () => {
        const editor = new Editor(createBackend('abc\nx\n12345'));
        editor.setCursor({ line: 0, column: 3 });
        editor.apply({ type: 'move', key: 'ArrowDown', shift: false });
        expect(editor.cursor).toEqual({ line: 1, column: 1 });
        editor.apply({ type: 'move', key: 'ArrowDown', shift: false });
        expect(editor.cursor).toEqual({ line: 2, column: 3 });

        editor.apply({ type: 'move', key: 'ArrowUp', shift: false });
        expect(editor.cursor).toEqual({ line: 1, column: 1 });
        editor.apply({ type: 'move', key: 'ArrowUp', shift: false });
        expect(editor.cursor).toEqual({ line: 0, column: 3 });
    });

    test('vertical movement at document boundaries stays on the boundary', () => {
        const editor = new Editor(createBackend('ab'));
        editor.setCursor({ line: 0, column: 1 });
        editor.apply({ type: 'move', key: 'ArrowUp', shift: false });
        expect(editor.cursor).toEqual({ line: 0, column: 0 });
        editor.apply({ type: 'move', key: 'ArrowDown', shift: false });
        expect(editor.cursor).toEqual({ line: 0, column: 2 });
    });

    test('tab inserts alignment spaces without a selection', () => {
        const editor = new Editor(createBackend('abc'));
        editor.setCursor({ line: 0, column: 1 });
        editor.apply({ type: 'tab' });

        expect(editor.text).toBe('a   bc');
        expect(editor.cursor).toEqual({ line: 0, column: 4 });
    });

    test('tab replaces a single-line selection with aligned spaces', () => {
        const editor = new Editor(createBackend('abcdef'));
        editor.setSelection({ line: 0, column: 1 }, { line: 0, column: 4 });
        editor.apply({ type: 'tab' });

        expect(editor.text).toBe('a   ef');
        expect(editor.cursor).toEqual({ line: 0, column: 4 });
        expect(editor.getSelection()).toBeNull();
    });

    test('tab indents every line in a multiline selection', () => {
        const editor = new Editor(createBackend('ab\ncd\nef'));
        editor.setSelection({ line: 0, column: 1 }, { line: 2, column: 1 });
        editor.apply({ type: 'tab' });

        expect(editor.text).toBe('    ab\n    cd\n    ef');
        expect(editor.getSelection()).toEqual({
            anchor: { line: 0, column: 5 },
            focus: { line: 2, column: 5 },
        });
        expect(editor.cursor).toEqual({ line: 2, column: 5 });
    });

    test('empty insertions and cuts are no-ops', () => {
        const editor = new Editor(createBackend('text'));
        editor.setCursor({ line: 0, column: 2 });

        expect(editor.apply({ type: 'insert', text: '' })).toEqual({
            startLine: 0,
            removeLineCount: 0,
            insertLineCount: 0,
            endLine: 0,
        });
        expect(editor.apply({ type: 'cut' })).toEqual({
            startLine: 0,
            removeLineCount: 0,
            insertLineCount: 0,
            endLine: 0,
        });
        expect(editor.text).toBe('text');
    });

    test('undo and redo actions return an empty change', () => {
        const editor = new Editor(createBackend('text'));
        for (const action of [{ type: 'undo' } as const, { type: 'redo' } as const]) {
            expect(editor.apply(action)).toEqual({
                startLine: 0,
                removeLineCount: 0,
                insertLineCount: 0,
                endLine: 0,
            });
        }
    });

    test('captures and restores text, cursor, and selection', () => {
        const editor = new Editor(createBackend('before'));
        editor.setSelection({ line: 0, column: 1 }, { line: 0, column: 4 });
        const memento = editor.captureMemento('insert');

        editor.apply({ type: 'insert', text: '-after-' });
        editor.restoreMemento(memento);

        expect(editor.text).toBe('before');
        expect(editor.cursor).toEqual({ line: 0, column: 4 });
        expect(editor.getSelection()).toEqual({
            anchor: { line: 0, column: 1 },
            focus: { line: 0, column: 4 },
        });
        expect(memento.category).toBe('insert');
    });
});
