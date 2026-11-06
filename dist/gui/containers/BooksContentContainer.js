import { UiStateStore } from '../../core/store/UiStateStore.js';
import { BookReaderModal } from '../reader/BookReaderModal.js';
import { BookCard } from '../components/BookCard.js';
import { BookItem } from '../../core/entities/book/BookItem.js';
import { BookBackgroundMenu } from '../menu/BookBackgroundMenu.js';
import { ContextMenu } from '../menu/ContextMenu.js';
export class BooksContentContainer {
    constructor(bookStore) {
        this.bookStore = bookStore;
        this.activeCards = [];
        this.rootElement = null;
        this.allSortedBooks = [];
        this.gridElement = null;
        this.currentTargetElement = null;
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
        targetElement.innerHTML = '<div class="loading">📚 Загрузка книжной полки...</div>';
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
            let rawBooks = apiResponse.books || [];
            rawBooks.sort((a, b) => {
                const seqA = a.sequence || '';
                const seqB = b.sequence || '';
                if (seqA && !seqB)
                    return -1;
                if (!seqA && seqB)
                    return 1;
                if (seqA !== seqB)
                    return seqA.localeCompare(seqB, 'ru');
                return (a.seq_number || 0) - (b.seq_number || 0);
            });
            if (filterTerm) {
                rawBooks = rawBooks.filter(b => (b.title && b.title.toLowerCase().includes(filterTerm)) ||
                    (b.sequence && b.sequence.toLowerCase().includes(filterTerm)));
            }
            this.allSortedBooks = rawBooks;
            if (this.allSortedBooks.length === 0) {
                const emptyDiv = document.createElement('div');
                emptyDiv.className = 'books-global-empty-state';
                emptyDiv.textContent = filterTerm ? '📚 Ничего не найдено' : '📚 Библиотека пуста.';
                this.rootElement.appendChild(emptyDiv);
                targetElement.appendChild(this.rootElement);
                this.bindBackgroundMenu();
                return this.rootElement;
            }
            this.gridElement = document.createElement('div');
            this.gridElement.className = 'books-unified-grid';
            this.rootElement.appendChild(this.gridElement);
            this.renderChunkIndex = 0;
            this.renderNextChunk();
        }
        catch (error) {
            console.error('❌ Ошибка рендеринга книг:', error);
            targetElement.innerHTML = '<div class="empty">❌ Ошибка при загрузке книг</div>';
        }
        targetElement.appendChild(this.rootElement);
        this.bindBackgroundMenu();
        return this.rootElement;
    }
    renderNextChunk() {
        if (!this.gridElement || this.renderChunkIndex >= this.allSortedBooks.length)
            return;
        const start = this.renderChunkIndex;
        const end = Math.min(start + this.chunkSize, this.allSortedBooks.length);
        const chunk = this.allSortedBooks.slice(start, end);
        chunk.forEach((bookData) => {
            const item = new BookItem({
                icon: 'book',
                isDirectory: false,
                isBook: true,
                name: bookData.sequence
                    ? `[${bookData.sequence} №${bookData.seq_number}] ${bookData.title}`
                    : bookData.title,
                path: bookData.path,
                hasCover: false,
                format: 'fb2'
            });
            const bookCard = new BookCard(item, this.bookStore);
            const cardElement = bookCard.render();
            this.activeCards.push(bookCard);
            cardElement.addEventListener('click', async (e) => {
                e.preventDefault();
                await this.reader.open(item);
            });
            this.gridElement?.appendChild(cardElement);
        });
        this.renderChunkIndex = end;
        if (this.renderChunkIndex < this.allSortedBooks.length) {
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
        this.currentTargetElement = null;
    }
}
//# sourceMappingURL=BooksContentContainer.js.map