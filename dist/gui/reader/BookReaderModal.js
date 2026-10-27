import { ToastService } from '../components/ToastService.js';
export class BookReaderModal {
    constructor(bookStore) {
        this.bookStore = bookStore;
        this.modalElement = null;
        this.contentContainer = null;
        this.currentBook = null;
        this.pages = [];
        this.currentPage = 0;
        this.saveTimer = null;
        this.bookmarkBtn = null;
    }
    async open(book) {
        this.close();
        this.currentBook = book;
        this.modalElement = document.createElement('div');
        this.modalElement.className = 'modal active book-reader-modal';
        const modalContent = document.createElement('div');
        modalContent.className = 'modal-content book-reader-content';
        const header = this.createHeader(book);
        this.contentContainer = document.createElement('div');
        this.contentContainer.className = 'book-reader-body';
        const loading = document.createElement('div');
        loading.className = 'book-reader-loading';
        loading.textContent = 'Загрузка книги...';
        this.contentContainer.appendChild(loading);
        const footer = this.createFooter();
        modalContent.append(header, this.contentContainer, footer);
        this.modalElement.appendChild(modalContent);
        document.body.appendChild(this.modalElement);
        this.modalElement.addEventListener('click', (e) => {
            if (e.target === this.modalElement)
                this.close();
        });
        const content = await this.bookStore.openBook(book);
        if (!content) {
            loading.textContent = 'Не удалось загрузить содержимое книги';
            return;
        }
        this.pages = this.paginate(content);
        const savedPosition = await this.bookStore.getProgress(book.path);
        if (savedPosition !== null && savedPosition < this.pages.length) {
            this.currentPage = savedPosition;
        }
        this.renderPage();
    }
    close() {
        if (this.saveTimer !== null) {
            window.clearTimeout(this.saveTimer);
            this.saveTimer = null;
        }
        if (this.currentBook) {
            this.saveProgressNow();
        }
        const existing = document.querySelector('.book-reader-modal');
        if (existing && existing.parentNode) {
            existing.parentNode.removeChild(existing);
        }
        this.modalElement = null;
        this.contentContainer = null;
        this.currentBook = null;
        this.pages = [];
        this.currentPage = 0;
        this.bookmarkBtn = null;
    }
    createHeader(book) {
        const header = document.createElement('div');
        header.className = 'modal-header book-reader-header';
        const title = document.createElement('div');
        title.className = 'book-reader-title';
        title.textContent = book.name;
        const actionsContainer = document.createElement('div');
        actionsContainer.className = 'book-reader-header-actions';
        actionsContainer.style.display = 'flex';
        actionsContainer.style.alignItems = 'center';
        actionsContainer.style.gap = '12px';
        this.bookmarkBtn = document.createElement('button');
        this.bookmarkBtn.className = 'book-reader-bookmark-btn';
        this.bookmarkBtn.title = 'Добавить закладку';
        Object.assign(this.bookmarkBtn.style, {
            background: 'none',
            border: 'none',
            color: 'var(--fg3)',
            cursor: 'pointer',
            fontSize: '1.1rem',
            display: 'flex',
            alignItems: 'center',
            padding: '4px',
            transition: 'color 0.2s'
        });
        this.bookmarkBtn.innerHTML = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
    </svg>
    `;
        this.bookmarkBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            await this.toggleBookmark();
        });
        const closeButton = document.createElement('button');
        closeButton.className = 'modal-close';
        closeButton.innerHTML = '×';
        closeButton.addEventListener('click', () => this.close());
        actionsContainer.append(this.bookmarkBtn, closeButton);
        header.append(title, actionsContainer);
        return header;
    }
    createFooter() {
        const footer = document.createElement('div');
        footer.className = 'modal-album-actions book-reader-footer';
        const prevBtn = document.createElement('button');
        prevBtn.className = 'modal-add-btn';
        prevBtn.innerHTML = '<span>← Назад</span>';
        prevBtn.addEventListener('click', () => this.goToPage(this.currentPage - 1));
        const pageInfo = document.createElement('span');
        pageInfo.className = 'book-reader-page-info';
        pageInfo.id = 'bookReaderPageInfo';
        pageInfo.textContent = '0 / 0';
        const nextBtn = document.createElement('button');
        nextBtn.className = 'modal-play-btn';
        nextBtn.innerHTML = '<span>Вперёд →</span>';
        nextBtn.addEventListener('click', () => this.goToPage(this.currentPage + 1));
        footer.append(prevBtn, pageInfo, nextBtn);
        return footer;
    }
    paginate(rawXml) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(rawXml, 'text/xml');
        const body = doc.querySelector('body');
        if (!body)
            return [this.createErrorPage('Не удалось найти текст книги в файле.')];
        const elements = body.querySelectorAll('p, title, subtitle, v');
        const paragraphs = [];
        elements.forEach(el => {
            if (el.tagName === 'title' || el.tagName === 'subtitle') {
                const text = el.textContent?.trim();
                if (text)
                    paragraphs.push(`<h2 class="book-chapter-title">${text}</h2>`);
            }
            else {
                const text = el.textContent?.trim();
                if (text)
                    paragraphs.push(`<p>${text}</p>`);
            }
        });
        if (paragraphs.length === 0) {
            return [this.createErrorPage('В книге нет текстового содержимого.')];
        }
        const pages = [];
        const chunkSize = 10;
        for (let i = 0; i < paragraphs.length; i += chunkSize) {
            const pageEl = document.createElement('div');
            pageEl.className = 'book-reader-page';
            pageEl.innerHTML = paragraphs.slice(i, i + chunkSize).join('\n');
            pages.push(pageEl);
        }
        return pages;
    }
    createErrorPage(message) {
        const pageEl = document.createElement('div');
        pageEl.className = 'book-reader-page';
        pageEl.textContent = message;
        return pageEl;
    }
    renderPage() {
        if (!this.contentContainer)
            return;
        const pageElement = this.pages[this.currentPage];
        if (!pageElement)
            return;
        this.contentContainer.innerHTML = '';
        this.contentContainer.appendChild(pageElement.cloneNode(true));
        this.contentContainer.scrollTop = 0;
        const pageInfo = document.getElementById('bookReaderPageInfo');
        if (pageInfo) {
            pageInfo.textContent = `${this.currentPage + 1} / ${this.pages.length}`;
        }
        this.checkCurrentPageBookmark();
        this.scheduleProgressSave();
    }
    goToPage(index) {
        if (index < 0 || index >= this.pages.length)
            return;
        this.currentPage = index;
        this.renderPage();
    }
    scheduleProgressSave() {
        if (this.saveTimer !== null) {
            window.clearTimeout(this.saveTimer);
        }
        this.saveTimer = window.setTimeout(() => {
            this.saveProgressNow();
        }, 1000);
    }
    async saveProgressNow() {
        if (!this.currentBook)
            return;
        await this.bookStore.saveProgress(this.currentBook.path, this.currentPage);
    }
    async checkCurrentPageBookmark() {
        if (!this.currentBook || !this.bookmarkBtn)
            return;
        try {
            const apiClient = this.bookStore.bookApiClient;
            const response = await apiClient.getBookmarks(this.currentBook.path);
            const bookmarks = response.bookmarks || [];
            const hasBookmark = bookmarks.some((bm) => Math.floor(bm.position) === this.currentPage);
            this.updateBookmarkIcon(hasBookmark);
        }
        catch (err) {
            console.warn('Failed to check bookmarks status', err);
        }
    }
    async toggleBookmark() {
        if (!this.currentBook || !this.bookmarkBtn)
            return;
        try {
            const apiClient = this.bookStore.bookApiClient;
            const response = await apiClient.getBookmarks(this.currentBook.path);
            const bookmarks = response.bookmarks || [];
            const existing = bookmarks.find((bm) => Math.floor(bm.position) === this.currentPage);
            if (existing) {
                await apiClient.deleteBookmark(existing.id);
                this.updateBookmarkIcon(false);
                ToastService.getInstance().show('Закладка удалена', 'info');
            }
            else {
                await apiClient.saveBookmark({
                    bookPath: this.currentBook.path,
                    position: this.currentPage,
                    text: `Страница ${this.currentPage + 1}`
                });
                this.updateBookmarkIcon(true);
                ToastService.getInstance().show('Закладка успешно сохранена', 'success');
            }
        }
        catch (err) {
            console.error('Failed to toggle bookmark state', err);
            ToastService.getInstance().show('Ошибка при изменении закладки', 'error');
        }
    }
    updateBookmarkIcon(isActive) {
        if (!this.bookmarkBtn)
            return;
        if (isActive) {
            this.bookmarkBtn.style.color = 'var(--yellow)';
            this.bookmarkBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"> <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path> </svg>`;
        }
        else {
            this.bookmarkBtn.style.color = 'var(--fg3)';
            this.bookmarkBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"> <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path> </svg>`;
        }
    }
}
//# sourceMappingURL=BookReaderModal.js.map