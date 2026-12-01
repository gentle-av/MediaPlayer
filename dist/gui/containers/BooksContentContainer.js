import { UiStateStore } from '../../core/store/UiStateStore.js';
import { BookReaderModal } from '../reader/BookReaderModal.js';
import { BookCard } from '../components/BookCard.js';
import { BookItem } from '../../core/entities/book/BookItem.js';
import { BookBackgroundMenu } from '../menu/BookBackgroundMenu.js';
import { ContextMenu } from '../menu/ContextMenu.js';
import { BookTreeBuilder, } from '../../core/entities/book/BookTreeBuilder.js';
export class BooksContentContainer {
    constructor(bookStore) {
        this.bookStore = bookStore;
        this.activeCards = [];
        this.rootElement = null;
        this.allBooks = [];
        this.treeRoot = null;
        this.currentVirtualPath = '';
        this.gridElement = null;
        this.breadcrumbsContainer = null;
        this.currentTargetElement = null;
        this.renderEntries = [];
        this.renderChunkIndex = 0;
        this.chunkSize = 40;
        this.reader = new BookReaderModal(this.bookStore);
        this.backgroundMenu = new BookBackgroundMenu(this.bookStore);
        this.contextMenu = new ContextMenu();
    }
    async render(targetElement) {
        if (!targetElement)
            return null;
        this.currentTargetElement = targetElement;
        this.dispose();
        targetElement.innerHTML =
            '<div class="loading">📚 Загрузка книжной полки...</div>';
        const uiState = UiStateStore.getInstance().getState();
        const filterTerm = uiState.searchQuery.toLowerCase().trim();
        this.rootElement = document.createElement('div');
        this.rootElement.className = 'books-tab-root';
        try {
            const apiClient = this.bookStore.bookApiClient;
            const apiResponse = await apiClient.getAllBooksFromDb();
            if (!targetElement.isConnected)
                return null;
            targetElement.innerHTML = '';
            this.allBooks = apiResponse.books || [];
            this.treeRoot = BookTreeBuilder.build(this.allBooks);
            if (this.allBooks.length === 0) {
                const emptyDiv = document.createElement('div');
                emptyDiv.className = 'books-empty-state';
                emptyDiv.textContent = '📚 Библиотека пуста.';
                this.rootElement.appendChild(emptyDiv);
                targetElement.appendChild(this.rootElement);
                this.bindBackgroundMenu();
                return this.rootElement;
            }
            if (!filterTerm) {
                this.breadcrumbsContainer = document.createElement('div');
                this.breadcrumbsContainer.className = 'explorer-header';
                this.rootElement.appendChild(this.breadcrumbsContainer);
            }
            this.gridElement = document.createElement('div');
            this.gridElement.className = 'books-unified-grid';
            this.rootElement.appendChild(this.gridElement);
            if (filterTerm) {
                this.renderSearchResults(filterTerm);
            }
            else {
                this.renderCurrentFolder();
            }
        }
        catch (error) {
            console.error('❌ Ошибка рендеринга книг:', error);
            targetElement.innerHTML =
                '<div class="empty">❌ Ошибка при загрузке книг</div>';
            return null;
        }
        targetElement.appendChild(this.rootElement);
        this.bindBackgroundMenu();
        return this.rootElement;
    }
    renderBreadcrumbs() {
        if (!this.breadcrumbsContainer)
            return;
        this.breadcrumbsContainer.innerHTML = '';
        const nav = document.createElement('div');
        nav.className = 'breadcrumbs';
        const segments = this.currentVirtualPath
            ? this.currentVirtualPath.split('/').filter((s) => s.length > 0)
            : [];
        const rootCrumb = document.createElement('div');
        rootCrumb.className =
            segments.length === 0 ? 'breadcrumb active' : 'breadcrumb-root';
        rootCrumb.innerHTML = '<span>📚 Библиотека</span>';
        rootCrumb.addEventListener('click', () => {
            if (this.currentVirtualPath !== '') {
                this.currentVirtualPath = '';
                this.renderCurrentFolder();
            }
        });
        nav.appendChild(rootCrumb);
        let accumulatedPath = '';
        segments.forEach((seg, index) => {
            accumulatedPath = accumulatedPath ? `${accumulatedPath}/${seg}` : seg;
            const targetPath = accumulatedPath;
            const isLast = index === segments.length - 1;
            const crumb = document.createElement('div');
            crumb.className = isLast ? 'breadcrumb active' : 'breadcrumb';
            const textSpan = document.createElement('span');
            textSpan.className = 'breadcrumb-text';
            textSpan.textContent = seg;
            crumb.appendChild(textSpan);
            if (!isLast) {
                crumb.addEventListener('click', () => {
                    this.currentVirtualPath = targetPath;
                    this.renderCurrentFolder();
                });
            }
            nav.appendChild(crumb);
        });
        this.breadcrumbsContainer.appendChild(nav);
    }
    renderCurrentFolder() {
        if (!this.treeRoot || !this.gridElement)
            return;
        const node = BookTreeBuilder.resolveNode(this.treeRoot, this.currentVirtualPath);
        this.currentVirtualPath = node.virtualPath;
        this.renderBreadcrumbs();
        this.clearCards();
        const items = [];
        node.folders.forEach((childNode) => {
            items.push(new BookItem({
                icon: 'folder',
                isDirectory: true,
                isBook: false,
                name: childNode.name,
                path: childNode.virtualPath,
            }));
        });
        node.books.forEach((bookData) => {
            items.push(this.createBookItemFromEntry(bookData));
        });
        this.renderEntries = items;
        this.renderChunkIndex = 0;
        this.renderNextChunk();
    }
    renderSearchResults(filterTerm) {
        if (!this.gridElement)
            return;
        this.clearCards();
        const matched = this.allBooks.filter((b) => {
            const title = BookTreeBuilder.getBookDisplayTitle(b).toLowerCase();
            const author = (b.author || '').toLowerCase();
            const sequence = (b.sequence || '').toLowerCase();
            return (title.includes(filterTerm) ||
                author.includes(filterTerm) ||
                sequence.includes(filterTerm));
        });
        if (matched.length === 0) {
            const emptyDiv = document.createElement('div');
            emptyDiv.className = 'books-empty-state';
            emptyDiv.textContent = '📚 Ничего не найдено';
            this.gridElement.appendChild(emptyDiv);
            return;
        }
        this.renderEntries = matched.map((b) => this.createBookItemFromEntry(b));
        this.renderChunkIndex = 0;
        this.renderNextChunk();
    }
    createBookItemFromEntry(bookData) {
        return new BookItem({
            icon: 'book',
            isDirectory: false,
            isBook: true,
            name: BookTreeBuilder.getBookDisplayTitle(bookData),
            path: bookData.path,
            hasCover: bookData.has_cover,
            author: bookData.author,
            format: 'fb2',
        });
    }
    clearCards() {
        if (this.gridElement) {
            this.gridElement.innerHTML = '';
        }
        this.activeCards.forEach((card) => card.dispose());
        this.activeCards = [];
    }
    renderNextChunk() {
        if (!this.gridElement || this.renderChunkIndex >= this.renderEntries.length)
            return;
        const start = this.renderChunkIndex;
        const end = Math.min(start + this.chunkSize, this.renderEntries.length);
        const chunk = this.renderEntries.slice(start, end);
        chunk.forEach((item) => {
            const bookCard = new BookCard(item, this.bookStore);
            const cardElement = bookCard.render();
            this.activeCards.push(bookCard);
            cardElement.addEventListener('click', async (e) => {
                e.preventDefault();
                if (item.isDirectory) {
                    this.currentVirtualPath = item.path;
                    this.renderCurrentFolder();
                }
                else {
                    await this.reader.open(item);
                }
            });
            this.gridElement?.appendChild(cardElement);
        });
        this.renderChunkIndex = end;
        if (this.renderChunkIndex < this.renderEntries.length) {
            setTimeout(() => this.renderNextChunk(), 0);
        }
    }
    bindBackgroundMenu() {
        if (!this.rootElement)
            return;
        this.backgroundMenu.bind(this.rootElement, this.contextMenu, async () => {
            if (this.currentTargetElement) {
                await this.render(this.currentTargetElement);
            }
        });
    }
    dispose() {
        this.backgroundMenu.close();
        this.contextMenu.close();
        if (this.rootElement && this.rootElement.parentNode) {
            this.rootElement.parentNode.removeChild(this.rootElement);
        }
        this.activeCards.forEach((card) => card.dispose());
        this.activeCards = [];
        this.reader.close();
        this.rootElement = null;
        this.gridElement = null;
        this.breadcrumbsContainer = null;
        this.currentTargetElement = null;
    }
}
//# sourceMappingURL=BooksContentContainer.js.map