export class BookNavigationPanel {
    constructor() {
        this.panelElement = null;
        this.activeTab = 'toc';
        this.tocItems = [];
        this.pages = [];
        this.onSelectPage = null;
    }
    toggle(hostContainer, tocItems, pages, currentPageIndex, onSelectPage, initialTab = 'toc') {
        if (this.panelElement && this.activeTab === initialTab) {
            this.close();
            return;
        }
        this.close();
        this.tocItems = tocItems;
        this.pages = pages;
        this.onSelectPage = onSelectPage;
        this.activeTab = initialTab;
        this.panelElement = document.createElement('div');
        this.panelElement.className = 'book-nav-panel';
        this.panelElement.addEventListener('click', (e) => e.stopPropagation());
        const tabsRow = document.createElement('div');
        tabsRow.className = 'book-nav-tabs';
        const tocTabBtn = document.createElement('button');
        tocTabBtn.className = `book-nav-tab ${this.activeTab === 'toc' ? 'active' : ''}`;
        tocTabBtn.textContent = `Оглавление (${tocItems.length})`;
        const searchTabBtn = document.createElement('button');
        searchTabBtn.className = `book-nav-tab ${this.activeTab === 'search' ? 'active' : ''}`;
        searchTabBtn.textContent = 'Поиск';
        const closeBtn = document.createElement('button');
        closeBtn.className = 'book-nav-close';
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', () => this.close());
        tabsRow.append(tocTabBtn, searchTabBtn, closeBtn);
        const bodyContainer = document.createElement('div');
        bodyContainer.className = 'book-nav-body';
        tocTabBtn.addEventListener('click', () => {
            this.activeTab = 'toc';
            tocTabBtn.classList.add('active');
            searchTabBtn.classList.remove('active');
            this.renderTocView(bodyContainer, currentPageIndex);
        });
        searchTabBtn.addEventListener('click', () => {
            this.activeTab = 'search';
            searchTabBtn.classList.add('active');
            tocTabBtn.classList.remove('active');
            this.renderSearchView(bodyContainer);
        });
        this.panelElement.append(tabsRow, bodyContainer);
        hostContainer.appendChild(this.panelElement);
        if (this.activeTab === 'toc') {
            this.renderTocView(bodyContainer, currentPageIndex);
        }
        else {
            this.renderSearchView(bodyContainer);
        }
    }
    close() {
        if (this.panelElement && this.panelElement.parentNode) {
            this.panelElement.parentNode.removeChild(this.panelElement);
        }
        this.panelElement = null;
    }
    findPageIndexForTocItem(item) {
        if (this.pages.length === 0)
            return 0;
        for (let i = 0; i < this.pages.length; i++) {
            if (this.pages[i].chapterOffsets.includes(item.charOffset)) {
                return i;
            }
        }
        const normalizedTitle = item.title.trim().toLowerCase();
        if (normalizedTitle) {
            for (let i = 0; i < this.pages.length; i++) {
                if (this.pages[i].chapterTitles.includes(normalizedTitle)) {
                    return i;
                }
            }
        }
        return this.findPageIndexByOffset(item.charOffset);
    }
    findPageIndexByOffset(charOffset) {
        if (this.pages.length === 0)
            return 0;
        for (let i = 0; i < this.pages.length; i++) {
            if (charOffset >= this.pages[i].startOffset && charOffset < this.pages[i].endOffset) {
                return i;
            }
        }
        if (charOffset >= this.pages[this.pages.length - 1].startOffset) {
            return this.pages.length - 1;
        }
        return 0;
    }
    resolveChapterTitle(charOffset) {
        if (this.tocItems.length === 0)
            return '';
        let matchedTitle = '';
        for (const item of this.tocItems) {
            if (item.charOffset <= charOffset) {
                matchedTitle = item.title;
            }
            else {
                break;
            }
        }
        return matchedTitle;
    }
    renderTocView(container, currentPageIndex) {
        container.innerHTML = '';
        const filterInput = document.createElement('input');
        filterInput.type = 'text';
        filterInput.className = 'book-nav-input';
        filterInput.placeholder = 'Фильтр по главам...';
        const list = document.createElement('div');
        list.className = 'book-nav-list';
        const renderList = (query) => {
            list.innerHTML = '';
            const q = query.trim().toLowerCase();
            const filtered = q
                ? this.tocItems.filter((item) => item.title.toLowerCase().includes(q))
                : this.tocItems;
            if (filtered.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'book-nav-empty';
                empty.textContent =
                    this.tocItems.length === 0 ? 'Оглавление отсутствует' : 'Главы не найдены';
                list.appendChild(empty);
                return;
            }
            filtered.forEach((item) => {
                const targetPage = this.findPageIndexForTocItem(item);
                const row = document.createElement('div');
                row.className = 'book-nav-item';
                if (targetPage === currentPageIndex) {
                    row.classList.add('active');
                }
                row.style.paddingLeft = `${12 + item.depth * 14}px`;
                const titleSpan = document.createElement('span');
                titleSpan.className = 'book-nav-item-title';
                titleSpan.textContent = item.title;
                const pageSpan = document.createElement('span');
                pageSpan.className = 'book-nav-item-page';
                pageSpan.textContent = `стр. ${targetPage + 1}`;
                row.append(titleSpan, pageSpan);
                row.addEventListener('click', () => {
                    if (this.onSelectPage) {
                        this.onSelectPage(targetPage);
                    }
                    this.close();
                });
                list.appendChild(row);
            });
        };
        filterInput.addEventListener('input', () => renderList(filterInput.value));
        container.append(filterInput, list);
        renderList('');
        filterInput.focus();
    }
    renderSearchView(container) {
        container.innerHTML = '';
        const searchInput = document.createElement('input');
        searchInput.type = 'text';
        searchInput.className = 'book-nav-input';
        searchInput.placeholder = 'Введите слово или фразу (от 2 символов)...';
        const statusLine = document.createElement('div');
        statusLine.className = 'book-nav-search-status';
        const resultsList = document.createElement('div');
        resultsList.className = 'book-nav-list';
        const executeSearch = (rawQuery) => {
            resultsList.innerHTML = '';
            const query = rawQuery.trim();
            if (query.length < 2) {
                statusLine.textContent = 'Минимум 2 символа для поиска';
                return;
            }
            const matches = this.searchInPages(query);
            statusLine.textContent = `Найдено совпадений: ${matches.length}`;
            if (matches.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'book-nav-empty';
                empty.textContent = 'Ничего не найдено';
                resultsList.appendChild(empty);
                return;
            }
            matches.forEach((match) => {
                const row = document.createElement('div');
                row.className = 'book-nav-search-item';
                const metaRow = document.createElement('div');
                metaRow.className = 'book-nav-search-meta';
                metaRow.textContent = match.chapterTitle
                    ? `Глава: ${match.chapterTitle} • стр. ${match.pageIndex + 1}`
                    : `Страница ${match.pageIndex + 1}`;
                const snippetEl = document.createElement('div');
                snippetEl.className = 'book-nav-search-snippet';
                snippetEl.textContent = match.snippet;
                row.append(metaRow, snippetEl);
                row.addEventListener('click', () => {
                    if (this.onSelectPage) {
                        this.onSelectPage(match.pageIndex, query);
                    }
                    this.close();
                });
                resultsList.appendChild(row);
            });
        };
        searchInput.addEventListener('input', () => executeSearch(searchInput.value));
        container.append(searchInput, statusLine, resultsList);
        searchInput.focus();
    }
    searchInPages(query) {
        const results = [];
        const lowerQuery = query.toLowerCase();
        const maxResults = 150;
        for (let pageIdx = 0; pageIdx < this.pages.length; pageIdx++) {
            if (results.length >= maxResults)
                break;
            const page = this.pages[pageIdx];
            const lowerText = page.plainText.toLowerCase();
            let pos = 0;
            while ((pos = lowerText.indexOf(lowerQuery, pos)) !== -1) {
                if (results.length >= maxResults)
                    break;
                const snippetStart = Math.max(0, pos - 45);
                const snippetEnd = Math.min(page.plainText.length, pos + query.length + 65);
                const prefix = snippetStart > 0 ? '...' : '';
                const suffix = snippetEnd < page.plainText.length ? '...' : '';
                const snippet = `${prefix}${page.plainText.slice(snippetStart, snippetEnd).trim()}${suffix}`;
                const absoluteOffset = page.startOffset + pos;
                const chapterTitle = this.resolveChapterTitle(absoluteOffset);
                results.push({
                    pageIndex: pageIdx,
                    chapterTitle,
                    snippet,
                });
                pos += lowerQuery.length;
            }
        }
        return results;
    }
}
//# sourceMappingURL=BookNavigationPanel.js.map