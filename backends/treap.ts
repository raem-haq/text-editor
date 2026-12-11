import { rootDir } from 'vitest/node';

export interface TreapNode<T> {
    value: T;
    priority: number;
    left: TreapNode<T> | null;
    right: TreapNode<T> | null;
    length: number;
    size: number;
}

function makeNode<T>(value: T): TreapNode<T> {
    return {
        value,
        priority: Math.random() * 10,
        left: null,
        right: null,
        length: 1,
        size: 1,
    };
}

function update<T>(n: TreapNode<T>): void {
    n.length = n.size + size(n.left) + size(n.right);
}

function size<T>(n: TreapNode<T> | null): number {
    return n?.length ?? 0;
}

function toArray<T>(n: TreapNode<T> | null): T[] {
    if (n === null) return [];
    return toArray(n.left).concat(n.value).concat(toArray(n.right));
}

function merge<T>(a: TreapNode<T> | null, b: TreapNode<T> | null): TreapNode<T> | null {
    if (a === null) return b;
    if (b === null) return a;
    if (a.priority > b.priority) {
        a.right = merge(a.right, b);
        update(a);
        return a;
    } else {
        b.left = merge(a, b.left);
        update(b);
        return b;
    }
}

function split<T>(
    n: TreapNode<T> | null,
    count: number,
): { lTreap: TreapNode<T> | null; rTreap: TreapNode<T> | null } {
    if (n === null) return { lTreap: null, rTreap: null };
    if (count <= size(n.left)) {
        const { lTreap, rTreap } = split(n.left, count);
        n.left = rTreap;
        update(n);
        return { lTreap, rTreap: n };
    } else {
        const { lTreap, rTreap } = split(n.right, count - size(n.left) - n.size);
        n.right = lTreap;
        update(n);
        return { lTreap: n, rTreap };
    }
}

function insert<T>(root: TreapNode<T> | null, v: T, index: number): TreapNode<T> {
    let newNode = makeNode(v);
    let { lTreap, rTreap } = split(root, index);
    return merge(merge(lTreap, newNode), rTreap)!;
}

function remove<T>(root: TreapNode<T> | null, index: number): TreapNode<T> | null {
    const { lTreap: lT, rTreap: r } = split(root, index - 1);
    const { rTreap: rT } = split(root, 1);
    return merge(lT, rT);
}
