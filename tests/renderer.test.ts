import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ArrayLinesBackend } from '../backends/arrayLines.js';
import { Editor } from '../editor/editor.js';
import { DOMRenderer } from '../view/domRenderer.js';

describe('DOMRenderer', () => {
    let textBox: HTMLDivElement;
    let placeholder: HTMLDivElement;
    let renderer: DOMRenderer;

    beforeEach(() => {
        document.body.innerHTML = '';
        textBox = document.createElement('div');
        textBox.id = 'text-box';
        placeholder = document.createElement('div');
        placeholder.textContent = 'Type to edit';
        document.body.append(textBox, placeholder);
        renderer = new DOMRenderer(textBox, placeholder);
    });

    test('renders every line and the cursor', () => {
        const editor = new Editor(new ArrayLinesBackend('ab\ncd'));
        editor.setCursor({ line: 1, column: 1 });

        renderer.render(editor);

        expect(textBox.children).toHaveLength(2);
        expect(textBox.children.item(0)?.textContent).toBe('ab');
        expect(textBox.children.item(1)?.textContent).toBe('cd');
        expect(textBox.children.item(1)?.querySelectorAll('.cursor')).toHaveLength(1);
        expect(textBox.children.item(1)?.childNodes.item(0)?.textContent).toBe('c');
        expect(placeholder.hidden).toBe(true);
    });

    test('renders a selection and handles a reversed selection', () => {
        const editor = new Editor(new ArrayLinesBackend('abcd'));
        editor.setSelection({ line: 0, column: 3 }, { line: 0, column: 1 });

        renderer.render(editor);

        const line = textBox.children.item(0);
        expect(line?.textContent).toBe('abcd');
        expect(line?.querySelector('.cursor')).not.toBeNull();
        expect(line?.querySelector('.selection')?.textContent).toBe('bc');
        expect(line?.childNodes.item(0)?.textContent).toBe('a');
    });

    test('renders an empty selection and its cursor', () => {
        const editor = new Editor(new ArrayLinesBackend('ab'));
        editor.setSelection({ line: 0, column: 1 }, { line: 0, column: 1 });

        renderer.render(editor);

        const emptySelection = textBox.querySelector('[data-empty-selection="true"]');
        expect(emptySelection?.textContent).toBe(' ');
        expect(textBox.querySelectorAll('.cursor')).toHaveLength(1);
        expect(textBox.querySelectorAll('.selection')).toHaveLength(1);
    });

    test('shows the placeholder for an empty document', () => {
        const editor = new Editor(new ArrayLinesBackend());

        renderer.render(editor);

        expect(textBox.classList.contains('is-empty')).toBe(true);
        expect(placeholder.hidden).toBe(false);
        expect(textBox.children).toHaveLength(1);
    });

    test('splices and renders a newly inserted line', () => {
        const editor = new Editor(new ArrayLinesBackend('ab'));
        editor.setCursor({ line: 0, column: 1 });

        renderer.render(editor);
        const change = editor.apply({ type: 'enter' });
        renderer.render(editor, change);

        expect(editor.text).toBe('a\nb');
        expect(textBox.children).toHaveLength(2);
        expect(textBox.children.item(0)?.textContent).toContain('a');
        expect(textBox.children.item(1)?.textContent).toBe('b');
        expect(textBox.children.item(1)?.querySelector('.cursor')).not.toBeNull();
    });

    test('splices and renders removal through the final line', () => {
        const editor = new Editor(new ArrayLinesBackend('one\ntwo'));
        editor.setCursor({ line: 1, column: 0 });

        renderer.render(editor);
        const change = editor.apply({ type: 'backspace' });
        renderer.render(editor, change);

        expect(editor.text).toBe('onetwo');
        expect(textBox.children).toHaveLength(1);
        expect(textBox.children.item(0)?.textContent).toBe('onetwo');
    });

    test('rejects invalid line splices', () => {
        const editor = new Editor(new ArrayLinesBackend('one\ntwo'));
        renderer.render(editor);

        expect(() =>
            renderer.render(editor, {
                startLine: 0,
                removeLineCount: 2,
                insertLineCount: 0,
                endLine: 0,
            }),
        ).toThrow(RangeError);
        expect(() =>
            renderer.render(editor, {
                startLine: 0,
                removeLineCount: 0,
                insertLineCount: -1,
                endLine: 0,
            }),
        ).toThrow(RangeError);
    });

    test('maps mouse targets to positions with caret position', () => {
        const editor = new Editor(new ArrayLinesBackend('ab\ncd'));
        renderer.render(editor);
        const line = textBox.children.item(1);
        expect(line).toBeInstanceOf(HTMLDivElement);
        if (!(line instanceof HTMLDivElement)) throw new Error('Missing line');

        const text = line.firstChild;
        expect(text).toBeInstanceOf(Text);
        if (!(text instanceof Text)) throw new Error('Missing text node');
        Object.defineProperty(document, 'caretPositionFromPoint', {
            configurable: true,
            value: vi.fn(() => ({ offsetNode: text, offset: 1 }) as unknown as CaretPosition),
        });

        const event = new MouseEvent('mousedown', { bubbles: true, clientX: 10 });
        line.dispatchEvent(event);

        expect(renderer.positionFromMouse(event)).toEqual({ line: 1, column: 1 });
    });

    test('returns null for mouse events outside rendered lines', () => {
        const editor = new Editor(new ArrayLinesBackend('text'));
        renderer.render(editor);

        const event = new MouseEvent('mousedown', { bubbles: true });
        textBox.parentElement?.dispatchEvent(event);

        expect(renderer.positionFromMouse(event)).toBeNull();
    });

    test('throws when mapping a mouse position before the first render', () => {
        const line = document.createElement('div');
        textBox.append(line);
        const event = new MouseEvent('mousedown');
        Object.defineProperty(event, 'target', { value: line });

        expect(() => renderer.positionFromMouse(event)).toThrow(
            'Cannot map mouse positions before the initial render.',
        );
    });

    test('calculates offsets without counting empty selection placeholders', () => {
        const line = document.createElement('div');
        const before = document.createTextNode('a');
        const empty = document.createElement('span');
        empty.dataset.emptySelection = 'true';
        empty.textContent = ' ';
        const after = document.createTextNode('b');
        line.append(before, empty, after);

        expect(renderer.offsetWithinLine(line, before, 1)).toBe(1);
        expect(renderer.offsetWithinLine(line, empty, 0)).toBe(1);
        expect(renderer.offsetWithinLine(line, after, 1)).toBe(2);
    });

    test('renders a selection across multiple lines', () => {
        const editor = new Editor(new ArrayLinesBackend('ab\ncd\nef'));
        editor.setSelection({ line: 0, column: 1 }, { line: 2, column: 1 });

        renderer.render(editor);

        expect(textBox.children.item(0)?.querySelector('.selection')?.textContent).toBe('b');
        expect(textBox.children.item(1)?.querySelector('.selection')?.textContent).toBe('cd');
        expect(textBox.children.item(2)?.querySelector('.selection')?.textContent).toBe('e');
        expect(textBox.children.item(2)?.querySelectorAll('.cursor')).toHaveLength(1);
    });

    test('incremental enter at the final line appends a correctly positioned line', () => {
        const editor = new Editor(new ArrayLinesBackend('ab'));
        editor.setCursor({ line: 0, column: 2 });
        renderer.render(editor);

        const change = editor.apply({ type: 'enter' });
        renderer.render(editor, change);

        expect(editor.text).toBe('ab\n');
        expect(textBox.children).toHaveLength(2);
        expect(textBox.children.item(0)?.textContent).toBe('ab');
        expect(textBox.children.item(1)?.textContent).toBe('');
        expect(textBox.children.item(1)?.querySelectorAll('.cursor')).toHaveLength(1);
    });

    test('mouse mapping is tied to the most recently rendered editor', () => {
        const editor = new Editor(new ArrayLinesBackend('ab'));
        renderer.render(editor);
        editor.setCursor({ line: 0, column: 1 });

        const line = textBox.children.item(0);
        if (!(line instanceof HTMLDivElement)) throw new Error('Missing line');
        Object.defineProperty(document, 'caretPositionFromPoint', {
            configurable: true,
            value: vi.fn(() => null),
        });

        const event = new MouseEvent('mousedown', { bubbles: true, clientX: 0 });
        line.dispatchEvent(event);
        expect(renderer.positionFromMouse(event)).toEqual({ line: 0, column: 0 });
    });
});
