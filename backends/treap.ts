import { rootDir } from 'vitest/node';

export interface TreapNode<T> {
    value: T;
    priority: number;
    left: TreapNode<T> | null;
    right: TreapNode<T> | null;
    length: number;
    size: number;
}

export class Treap<T> {
    private readonly root: TreapNode<T> | null = null;

    private makeNode(value: T): TreapNode<T> {
        return {
            value,
            priority: Math.random(),
            left: null,
            right: null,
            length: 1,
            size: 1,
        };
    }

    private update(n: TreapNode<T>): void {
        n.length = n.size + this.sizeNode(n.left) + this.sizeNode(n.right);
    }

    private sizeNode(n: TreapNode<T> | null): number {
        return n?.length ?? 0;
    }

    size() {
        return this.sizeNode(this.root);
    }

    private SubTreapToArray(n: TreapNode<T> | null): T[] {
        if (n === null) return [];
        return this.SubTreapToArray(n.left).concat(n.value).concat(this.SubTreapToArray(n.right));
    }

    toArray(): T[] {
        return this.SubTreapToArray(this.root);
    }

    merge(a: TreapNode<T> | null, b: TreapNode<T> | null): TreapNode<T> | null {
        if (a === null) return b;
        if (b === null) return a;
        if (a.priority > b.priority) {
            a.right = this.merge(a.right, b);
            this.update(a);
            return a;
        } else {
            b.left = this.merge(a, b.left);
            this.update(b);
            return b;
        }
    }

    split(
        n: TreapNode<T> | null,
        count: number,
    ): { lTreap: TreapNode<T> | null; rTreap: TreapNode<T> | null } {
        if (n === null) return { lTreap: null, rTreap: null };
        if (count <= this.sizeNode(n.left)) {
            const { lTreap, rTreap } = this.split(n.left, count);
            n.left = rTreap;
            this.update(n);
            return { lTreap, rTreap: n };
        } else {
            const { lTreap, rTreap } = this.split(n.right, count - this.sizeNode(n.left) - n.size);
            n.right = lTreap;
            this.update(n);
            return { lTreap: n, rTreap };
        }
    }

    insert(v: T, index: number): TreapNode<T> {
        let newNode = this.makeNode(v);
        let { lTreap, rTreap } = this.split(this.root, index);
        return this.merge(this.merge(lTreap, newNode), rTreap)!;
    }

    remove(index: number): TreapNode<T> | null {
        const { lTreap: lT, rTreap: r } = this.split(this.root, index - 1);
        const { rTreap: rT } = this.split(this.root, 1);
        return this.merge(lT, rT);
    }
}
