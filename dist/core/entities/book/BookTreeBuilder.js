export class BookTreeBuilder {
    static build(entries) {
        const root = {
            name: 'Библиотека',
            virtualPath: '',
            folders: new Map(),
            books: [],
        };
        if (!entries || entries.length === 0) {
            return root;
        }
        const dirSegmentsList = entries.map((entry) => {
            const normalized = entry.path.replace(/\\/g, '/');
            const parts = normalized.split('/').filter((p) => p.length > 0);
            return parts.slice(0, -1);
        });
        const commonPrefixLength = this.findCommonPrefixLength(dirSegmentsList);
        entries.forEach((entry, idx) => {
            const relDirs = dirSegmentsList[idx].slice(commonPrefixLength);
            let current = root;
            for (const segment of relDirs) {
                let child = current.folders.get(segment);
                if (!child) {
                    const nextVirtualPath = current.virtualPath
                        ? `${current.virtualPath}/${segment}`
                        : segment;
                    child = {
                        name: segment,
                        virtualPath: nextVirtualPath,
                        folders: new Map(),
                        books: [],
                    };
                    current.folders.set(segment, child);
                }
                current = child;
            }
            current.books.push(entry);
        });
        this.sortTreeRecursive(root);
        return root;
    }
    static resolveNode(root, virtualPath) {
        if (!virtualPath)
            return root;
        const segments = virtualPath.split('/').filter((s) => s.length > 0);
        let current = root;
        for (const seg of segments) {
            const next = current.folders.get(seg);
            if (!next) {
                return root;
            }
            current = next;
        }
        return current;
    }
    static getBookDisplayTitle(book) {
        const rawTitle = (book.title || '').trim();
        if (rawTitle.length > 0) {
            return rawTitle;
        }
        const fileName = book.path.split('/').pop() || book.path;
        return fileName.replace(/\.[^/.]+$/, '');
    }
    static findCommonPrefixLength(paths) {
        if (paths.length === 0)
            return 0;
        if (paths.length === 1) {
            const single = paths[0];
            const booksIdx = single.findIndex((s) => s.toLowerCase() === 'books');
            if (booksIdx !== -1 && booksIdx + 1 < single.length) {
                return booksIdx + 1;
            }
            return Math.max(0, single.length - 1);
        }
        let prefixLen = 0;
        const first = paths[0];
        while (prefixLen < first.length) {
            const candidate = first[prefixLen];
            const allMatch = paths.every((segments) => prefixLen < segments.length && segments[prefixLen] === candidate);
            if (!allMatch)
                break;
            prefixLen++;
        }
        return prefixLen;
    }
    static sortTreeRecursive(node) {
        const sortedEntries = Array.from(node.folders.entries()).sort((a, b) => a[0].localeCompare(b[0], 'ru', { sensitivity: 'base' }));
        node.folders = new Map(sortedEntries);
        node.books.sort((a, b) => {
            const seqA = (a.sequence || '').trim();
            const seqB = (b.sequence || '').trim();
            if (seqA && seqB && seqA === seqB) {
                const numDiff = (a.seq_number || 0) - (b.seq_number || 0);
                if (numDiff !== 0)
                    return numDiff;
            }
            return this.getBookDisplayTitle(a).localeCompare(this.getBookDisplayTitle(b), 'ru', { sensitivity: 'base' });
        });
        node.folders.forEach((child) => this.sortTreeRecursive(child));
    }
}
//# sourceMappingURL=BookTreeBuilder.js.map