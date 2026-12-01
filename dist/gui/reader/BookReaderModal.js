import { BookmarkManager } from './BookmarkManager.js';
import { BookNavigationPanel, } from './BookNavigationPanel.js';
export class BookReaderModal {
    constructor(bookStore) {
        this.bookStore = bookStore;
        this.modalElement = null;
        this.modalContentElement = null;
        this.contentContainer = null;
        this.currentBook = null;
        this.pages = [];
        this.tocItems = [];
        this.currentPage = 0;
        this.activeHighlightQuery = null;
        this.saveTimer = null;
        this.bookmarkBtn = null;
        this.bookmarkManager = new BookmarkManager(this.bookStore);
        this.navigationPanel = new BookNavigationPanel();
    }
    async open(book) {
        this.close();
        this.currentBook = book;
        this.modalElement = document.createElement('div');
        this.modalElement.className = 'modal active book-reader-modal';
        const modalContent = document.createElement('div');
        modalContent.className = 'modal-content book-reader-content';
        this.modalContentElement = modalContent;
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
        const [content, toc] = await Promise.all([
            this.bookStore.openBook(book),
            this.bookStore.getBookToc(book.path),
        ]);
        if (!this.modalElement)
            return;
        if (!content) {
            loading.textContent = 'Не удалось загрузить содержимое книги';
            return;
        }
        this.tocItems = toc;
        this.pages = this.paginate(content);
        const savedProgress = await this.bookStore.getProgress(book.path);
        if (savedProgress !== null && savedProgress < this.pages.length) {
            this.currentPage = savedProgress;
        }
        const autoPageTarget = await this.bookmarkManager.checkInitialAutoTransition(book.path, this.pages.length);
        if (autoPageTarget !== null) {
            this.currentPage = autoPageTarget;
        }
        this.renderPage();
    }
    close() {
        this.navigationPanel.close();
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
        this.modalContentElement = null;
        this.contentContainer = null;
        this.currentBook = null;
        this.pages = [];
        this.tocItems = [];
        this.currentPage = 0;
        this.activeHighlightQuery = null;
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
        actionsContainer.style.gap = '10px';
        const tocBtn = this.createHeaderIconButton('Оглавление', `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <line x1="8" y1="6" x2="21" y2="6"></line>
    <line x1="8" y1="12" x2="21" y2="12"></line>
    <line x1="8" y1="18" x2="21" y2="18"></line>
    <line x1="3" y1="6" x2="3.01" y2="6"></line>
    <line x1="3" y1="12" x2="3.01" y2="12"></line>
    <line x1="3" y1="18" x2="3.01" y2="18"></line>
    </svg>`, () => this.openNavigation('toc'));
        const searchBtn = this.createHeaderIconButton('Поиск в книге', `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="11" cy="11" r="8"></circle>
    <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
    </svg>`, () => this.openNavigation('search'));
        this.bookmarkBtn = this.createHeaderIconButton('Добавить закладку', `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
    </svg>`, async () => {
            if (!this.currentBook)
                return;
            const isBookmarked = await this.bookmarkManager.toggleBookmark(this.currentBook.path, this.currentPage);
            this.updateBookmarkIcon(isBookmarked);
        });
        this.bookmarkBtn.classList.add('book-reader-bookmark-btn');
        const closeButton = document.createElement('button');
        closeButton.className = 'modal-close';
        closeButton.innerHTML = '×';
        closeButton.addEventListener('click', () => this.close());
        actionsContainer.append(tocBtn, searchBtn, this.bookmarkBtn, closeButton);
        header.append(title, actionsContainer);
        return header;
    }
    createHeaderIconButton(tooltip, svgHtml, onClick) {
        const btn = document.createElement('button');
        btn.className = 'book-reader-icon-btn';
        btn.title = tooltip;
        btn.innerHTML = svgHtml;
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            void onClick();
        });
        return btn;
    }
    openNavigation(tab) {
        if (!this.modalContentElement || this.pages.length === 0)
            return;
        this.navigationPanel.toggle(this.modalContentElement, this.tocItems, this.pages, this.currentPage, (targetPage, highlightQuery) => {
            this.activeHighlightQuery = highlightQuery || null;
            this.goToPage(targetPage);
        }, tab);
    }
    createFooter() {
        const footer = document.createElement('div');
        footer.className = 'modal-album-actions book-reader-footer';
        const prevBtn = document.createElement('button');
        prevBtn.className = 'modal-add-btn';
        prevBtn.innerHTML = '<span>← Назад</span>';
        prevBtn.addEventListener('click', () => {
            this.activeHighlightQuery = null;
            this.goToPage(this.currentPage - 1);
        });
        const pageInfo = document.createElement('span');
        pageInfo.className = 'book-reader-page-info';
        pageInfo.id = 'bookReaderPageInfo';
        pageInfo.textContent = '0 / 0';
        const nextBtn = document.createElement('button');
        nextBtn.className = 'modal-play-btn';
        nextBtn.innerHTML = '<span>Вперёд →</span>';
        nextBtn.addEventListener('click', () => {
            this.activeHighlightQuery = null;
            this.goToPage(this.currentPage + 1);
        });
        footer.append(prevBtn, pageInfo, nextBtn);
        return footer;
    }
    paginate(rawHtml) {
        const container = document.createElement('div');
        container.innerHTML = rawHtml;
        const entries = [];
        const normalizeTitle = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();
        let tocCursor = 0;
        container.querySelectorAll('h2, h3, p, blockquote, pre').forEach((el) => {
            const text = (el.textContent || '').trim();
            if (!text)
                return;
            if (el.tagName === 'H2' || el.tagName === 'H3') {
                const normText = normalizeTitle(text);
                let matchedToc;
                for (let j = tocCursor; j < Math.min(this.tocItems.length, tocCursor + 3); j++) {
                    if (normalizeTitle(this.tocItems[j].title) === normText) {
                        matchedToc = this.tocItems[j];
                        tocCursor = j + 1;
                        break;
                    }
                }
                entries.push({
                    html: `<h2 class="book-chapter-title">${this.escapeHtml(text)}</h2>`,
                    text,
                    isHeading: true,
                    tocOffset: matchedToc?.charOffset,
                });
            }
            else {
                entries.push({
                    html: `<p>${this.escapeHtml(text)}</p>`,
                    text,
                    isHeading: false,
                });
            }
        });
        if (entries.length === 0) {
            const fallback = (container.textContent || '').trim();
            if (!fallback) {
                return [
                    {
                        element: this.createErrorPage('В книге нет текстового содержимого.'),
                        plainText: '',
                        startOffset: 0,
                        endOffset: 0,
                        chapterOffsets: [],
                        chapterTitles: [],
                    },
                ];
            }
            entries.push({
                html: `<p>${this.escapeHtml(fallback)}</p>`,
                text: fallback,
                isHeading: false,
            });
        }
        const pages = [];
        const chunkSize = 10;
        let runningOffset = 0;
        let currentChunk = [];
        const flushChunk = () => {
            if (currentChunk.length === 0)
                return;
            const firstHeadingWithOffset = currentChunk.find((item) => item.isHeading && item.tocOffset !== undefined);
            if (firstHeadingWithOffset &&
                firstHeadingWithOffset.tocOffset !== undefined) {
                runningOffset = firstHeadingWithOffset.tocOffset;
            }
            const pageEl = document.createElement('div');
            pageEl.className = 'book-reader-page';
            pageEl.innerHTML = currentChunk.map((item) => item.html).join('\n');
            const plainText = currentChunk.map((item) => item.text).join(' ');
            const startOffset = runningOffset;
            const endOffset = startOffset + plainText.length + 1;
            runningOffset = endOffset;
            const chapterOffsets = [];
            const chapterTitles = [];
            currentChunk.forEach((item) => {
                if (item.isHeading) {
                    chapterTitles.push(normalizeTitle(item.text));
                    if (item.tocOffset !== undefined) {
                        chapterOffsets.push(item.tocOffset);
                    }
                }
            });
            pages.push({
                element: pageEl,
                plainText,
                startOffset,
                endOffset,
                chapterOffsets,
                chapterTitles,
            });
            currentChunk = [];
        };
        for (const entry of entries) {
            const isChapterStart = entry.tocOffset !== undefined ||
                (this.tocItems.length === 0 && entry.isHeading);
            if (isChapterStart && currentChunk.length > 0) {
                flushChunk();
            }
            currentChunk.push(entry);
            if (currentChunk.length >= chunkSize) {
                flushChunk();
            }
        }
        flushChunk();
        return pages;
    }
    escapeHtml(text) {
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }
    createErrorPage(message) {
        const pageEl = document.createElement('div');
        pageEl.className = 'book-reader-page';
        pageEl.textContent = message;
        return pageEl;
    }
    async renderPage() {
        if (!this.contentContainer)
            return;
        const pageDescriptor = this.pages[this.currentPage];
        if (!pageDescriptor)
            return;
        this.contentContainer.innerHTML = '';
        const clonedPage = pageDescriptor.element.cloneNode(true);
        if (this.activeHighlightQuery) {
            this.highlightMatches(clonedPage, this.activeHighlightQuery);
        }
        this.contentContainer.appendChild(clonedPage);
        const firstHighlight = this.contentContainer.querySelector('.book-search-highlight');
        if (firstHighlight) {
            firstHighlight.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
        else {
            this.contentContainer.scrollTop = 0;
        }
        const pageInfo = document.getElementById('bookReaderPageInfo');
        if (pageInfo) {
            const chapter = this.navigationPanel.resolveChapterTitle(pageDescriptor.startOffset);
            pageInfo.textContent = chapter
                ? `${chapter} • ${this.currentPage + 1} / ${this.pages.length}`
                : `${this.currentPage + 1} / ${this.pages.length}`;
        }
        await this.checkCurrentPageBookmark();
        this.scheduleProgressSave();
    }
    highlightMatches(root, query) {
        const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`(${escaped})`, 'gi');
        root.querySelectorAll('h2, p').forEach((node) => {
            const text = node.textContent || '';
            if (!regex.test(text))
                return;
            regex.lastIndex = 0;
            const safeHtml = this.escapeHtml(text).replace(new RegExp(`(${this.escapeHtml(escaped)})`, 'gi'), '<mark class="book-search-highlight">$1</mark>');
            node.innerHTML = safeHtml;
        });
    }
    goToPage(index) {
        if (index < 0 || index >= this.pages.length)
            return;
        this.currentPage = index;
        void this.renderPage();
    }
    scheduleProgressSave() {
        if (this.saveTimer !== null) {
            window.clearTimeout(this.saveTimer);
        }
        this.saveTimer = window.setTimeout(() => {
            void this.saveProgressNow();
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
        const isBookmarked = await this.bookmarkManager.isPageBookmarked(this.currentBook.path, this.currentPage);
        this.updateBookmarkIcon(isBookmarked);
    }
    updateBookmarkIcon(isActive) {
        if (!this.bookmarkBtn)
            return;
        if (isActive) {
            this.bookmarkBtn.style.color = 'var(--yellow)';
            this.bookmarkBtn.innerHTML =
                '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>';
        }
        else {
            this.bookmarkBtn.style.color = 'var(--fg3)';
            this.bookmarkBtn.innerHTML =
                '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>';
        }
    }
}
//# sourceMappingURL=BookReaderModal.js.map