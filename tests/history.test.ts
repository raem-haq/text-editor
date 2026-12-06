import { describe, expect, test } from 'vitest';
import { ArrayLinesBackend } from '../backends/arrayLines.js';
import { Editor } from '../editor/editor.js';
import { EditorHistory } from '../history/history.js';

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

    test('undo and redo restore selection as well as text', () => {
        const editor = new Editor(new ArrayLinesBackend('abcdef'));
        const history = new EditorHistory();
        editor.setSelection({ line: 0, column: 1 }, { line: 0, column: 4 });

        const insert = { type: 'insert', text: '-' } as const;
        history.record(editor, insert);
        editor.apply(insert);

        expect(history.undo(editor)).toBe(true);
        expect(editor.text).toBe('abcdef');
        expect(editor.cursor).toEqual({ line: 0, column: 4 });
        expect(editor.getSelection()).toEqual({
            anchor: { line: 0, column: 1 },
            focus: { line: 0, column: 4 },
        });

        expect(history.redo(editor)).toBe(true);
        expect(editor.text).toBe('a-ef');
        expect(editor.cursor).toEqual({ line: 0, column: 2 });
        expect(editor.getSelection()).toBeNull();
    });

    test('cut with no selection and backspace at start are not recorded', () => {
        const editor = new Editor(new ArrayLinesBackend('text'));
        const history = new EditorHistory();

        editor.setCursor({ line: 0, column: 0 });
        history.record(editor, { type: 'cut' });
        history.record(editor, { type: 'backspace' });

        expect(history.undoStack).toHaveLength(0);
        expect(history.redoStack).toHaveLength(0);
    });

    test('redo replaces and trims history independently for undo', () => {
        const editor = new Editor(new ArrayLinesBackend('a'));
        const history = new EditorHistory(2);
        editor.setCursor({ line: 0, column: 1 });

        const addB = { type: 'insert', text: 'b' } as const;
        history.record(editor, addB);
        editor.apply(addB);
        history.undo(editor);
        history.redo(editor);

        expect(editor.text).toBe('ab');
        expect(history.undo(editor)).toBe(true);
        expect(editor.text).toBe('a');
        expect(history.redo(editor)).toBe(true);
        expect(editor.text).toBe('ab');
    });
});
