import { ToastService } from '../components/ToastService.js';
export class BookmarkManager {
    constructor(bookStore) {
        this.bookStore = bookStore;
    }
    getApiClient() {
        return this.bookStore.bookApiClient;
    }
    async checkInitialAutoTransition(bookPath, totalPages) {
        try {
            const response = await this.getApiClient().getBookmarks(bookPath);
            const bookmarks = response.bookmarks || [];
            if (bookmarks.length > 0) {
                const validBookmark = bookmarks.find((bm) => Math.floor(bm.position) > 0);
                if (validBookmark) {
                    const targetPage = Math.floor(validBookmark.position);
                    if (targetPage < totalPages) {
                        console.log(`[BookmarkManager] Обнаружена закладка. Автопереход на страницу: ${targetPage + 1}`);
                        return targetPage;
                    }
                }
            }
        }
        catch (err) {
            console.warn('[BookmarkManager] Ошибка при проверке автоперехода:', err);
        }
        return null;
    }
    async isPageBookmarked(bookPath, pageIndex) {
        try {
            const response = await this.getApiClient().getBookmarks(bookPath);
            const bookmarks = response.bookmarks || [];
            return bookmarks.some((bm) => Math.floor(bm.position) === pageIndex);
        }
        catch (err) {
            console.warn('[BookmarkManager] Ошибка проверки статуса страницы:', err);
            return false;
        }
    }
    async toggleBookmark(bookPath, pageIndex) {
        try {
            const apiClient = this.getApiClient();
            const response = await apiClient.getBookmarks(bookPath);
            const bookmarks = response.bookmarks || [];
            const existing = bookmarks.find((bm) => Math.floor(bm.position) === pageIndex);
            if (existing) {
                await apiClient.deleteBookmark(existing.id);
                ToastService.getInstance().show('Закладка удалена', 'info');
                return false;
            }
            else {
                await apiClient.saveBookmark({
                    bookPath: bookPath,
                    position: pageIndex,
                    text: `Страница ${pageIndex + 1}`
                });
                ToastService.getInstance().show('Закладка успешно сохранена', 'success');
                return true;
            }
        }
        catch (err) {
            console.error('[BookmarkManager] Не удалось переключить закладку:', err);
            ToastService.getInstance().show('Ошибка при изменении закладки', 'error');
            return false;
        }
    }
}
//# sourceMappingURL=BookmarkManager.js.map