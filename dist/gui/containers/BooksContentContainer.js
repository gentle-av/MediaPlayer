import { UiStateStore } from '../../core/store/UiStateStore.js';
import { BookReaderModal } from '../reader/BookReaderModal.js';
import { BookCard } from '../components/BookCard.js';
import { BookItem } from '../../core/entities/book/BookItem.js';
export class BooksContentContainer {
    constructor(bookStore) {
        this.bookStore = bookStore;
        this.activeCards = [];
        this.rootElement = null;
        this.booksPerPage = 20;
        this.currentPageIndex = 0;
        this.allSortedBooks = [];
        this.gridElement = null;
        this.loadMoreBtn = null;
        this.reader = new BookReaderModal(this.bookStore);
    }
    async render(targetElement) {
        if (!targetElement)
            return null;
        this.dispose();
        targetElement.innerHTML = '';
        this.currentPageIndex = 0;
        const uiState = UiStateStore.getInstance().getState();
        const filterTerm = uiState.searchQuery.toLowerCase().trim();
        this.rootElement = document.createElement('div');
        this.rootElement.className = 'books-tab-root';
        try {
            const apiClient = this.bookStore.bookApiClient;
            const apiResponse = await apiClient.getAllBooksFromDb();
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
                return this.rootElement;
            }
            this.gridElement = document.createElement('div');
            this.gridElement.className = 'books-unified-grid';
            this.rootElement.appendChild(this.gridElement);
            this.renderNextBatch();
            if (this.allSortedBooks.length > this.booksPerPage) {
                this.createLoadMoreButton();
            }
        }
        catch (error) {
            console.error('❌ Ошибка рендеринга:', error);
        }
        targetElement.appendChild(this.rootElement);
        return this.rootElement;
    }
    renderNextBatch() {
        if (!this.gridElement)
            return;
        const start = this.currentPageIndex * this.booksPerPage;
        const end = Math.min(start + this.booksPerPage, this.allSortedBooks.length);
        const batch = this.allSortedBooks.slice(start, end);
        batch.forEach((bookData) => {
            const item = new BookItem({
                icon: 'book',
                isDirectory: false,
                isBook: true,
                name: bookData.sequence
                    ? `[${bookData.sequence} №${bookData.seq_number}] ${bookData.title}`
                    : bookData.title,
                path: bookData.path,
                hasCover: bookData.has_cover,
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
        this.currentPageIndex++;
        this.updateLoadMoreButtonVisibility();
    }
    createLoadMoreButton() {
        this.loadMoreBtn = document.createElement('button');
        this.loadMoreBtn.className = 'books-load-more-btn';
        this.loadMoreBtn.textContent = 'Загрузить ещё книги...';
        Object.assign(this.loadMoreBtn.style, {
            display: 'block',
            margin: '20px auto',
            padding: '10px 24px',
            backgroundColor: 'var(--bg3)',
            color: 'var(--fg)',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer'
        });
        this.loadMoreBtn.addEventListener('click', () => this.renderNextBatch());
        this.rootElement?.appendChild(this.loadMoreBtn);
    }
    updateLoadMoreButtonVisibility() {
        if (!this.loadMoreBtn)
            return;
        if (this.currentPageIndex * this.booksPerPage >= this.allSortedBooks.length) {
            this.loadMoreBtn.style.display = 'none';
        }
    }
    dispose() {
        if (this.rootElement && this.rootElement.parentNode) {
            this.rootElement.parentNode.removeChild(this.rootElement);
        }
        this.activeCards.forEach((card) => card.dispose());
        this.activeCards = [];
        this.reader.close();
        this.rootElement = null;
        this.gridElement = null;
        this.loadMoreBtn = null;
    }
}
//# sourceMappingURL=BooksContentContainer.js.map