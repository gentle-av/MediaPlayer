import { UiStateStore } from '../../core/store/UiStateStore.js';
import { BookReaderModal } from '../reader/BookReaderModal.js';
import { BookCard } from '../components/BookCard.js';
import { BookItem } from '../../core/entities/book/BookItem.js';
export class BooksContentContainer {
    constructor(bookStore) {
        this.bookStore = bookStore;
        this.activeCards = [];
        this.rootElement = null;
        this.reader = new BookReaderModal(this.bookStore);
    }
    async render(targetElement) {
        if (!targetElement)
            return null;
        this.dispose();
        targetElement.innerHTML = '';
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
                if (seqA !== seqB) {
                    return seqA.localeCompare(seqB, 'ru');
                }
                return (a.seq_number || 0) - (b.seq_number || 0);
            });
            if (filterTerm) {
                rawBooks = rawBooks.filter(b => (b.title && b.title.toLowerCase().includes(filterTerm)) ||
                    (b.sequence && b.sequence.toLowerCase().includes(filterTerm)));
            }
            if (rawBooks.length === 0) {
                const emptyDiv = document.createElement('div');
                emptyDiv.className = 'books-global-empty-state';
                emptyDiv.textContent = filterTerm ? '📚 Ничего не найдено' : '📚 Библиотека пуста. Запустите сканирование.';
                this.rootElement.appendChild(emptyDiv);
                targetElement.appendChild(this.rootElement);
                return this.rootElement;
            }
            const gridElement = document.createElement('div');
            gridElement.className = 'books-unified-grid';
            rawBooks.forEach((bookData) => {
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
                gridElement.appendChild(cardElement);
            });
            this.rootElement.appendChild(gridElement);
        }
        catch (error) {
            console.error('❌ Ошибка при рендеринге списка книг из БД:', error);
            const errorDiv = document.createElement('div');
            errorDiv.className = 'books-global-empty-state';
            errorDiv.textContent = '❌ Не удалось загрузить книги из базы данных';
            this.rootElement.appendChild(errorDiv);
        }
        targetElement.appendChild(this.rootElement);
        return this.rootElement;
    }
    dispose() {
        if (this.rootElement && this.rootElement.parentNode) {
            this.rootElement.parentNode.removeChild(this.rootElement);
        }
        this.activeCards.forEach((card) => card.dispose());
        this.activeCards = [];
        this.reader.close();
        this.rootElement = null;
    }
}
//# sourceMappingURL=BooksContentContainer.js.map