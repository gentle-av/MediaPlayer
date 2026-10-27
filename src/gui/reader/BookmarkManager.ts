import { BookItem } from '../../core/entities/book/BookItem.js';
import { BookStore } from '../../core/store/BookStore.js';
import { BookApiClient } from '../../core/api/BookApiClient.js';
import { ToastService } from '../components/ToastService.js';

export class BookmarkManager {
  constructor(private readonly bookStore: BookStore) {}

  private getApiClient(): BookApiClient {
    return (this.bookStore as any).bookApiClient as BookApiClient;
  }

  public async checkInitialAutoTransition(bookPath: string, totalPages: number): Promise<number | null> {
    try {
      const response = await this.getApiClient().getBookmarks(bookPath);
      const bookmarks = response.bookmarks || [];
      if (bookmarks.length > 0) {
        const validBookmark = bookmarks.find((bm: any) => Math.floor(bm.position) > 0);
        if (validBookmark) {
          const targetPage = Math.floor(validBookmark.position);
          if (targetPage < totalPages) {
            console.log(`[BookmarkManager] Обнаружена закладка. Автопереход на страницу: ${targetPage + 1}`);
            return targetPage;
          }
        }
      }
    } catch (err) {
      console.warn('[BookmarkManager] Ошибка при проверке автоперехода:', err);
    }
    return null;
  }

  public async isPageBookmarked(bookPath: string, pageIndex: number): Promise<boolean> {
    try {
      const response = await this.getApiClient().getBookmarks(bookPath);
      const bookmarks = response.bookmarks || [];
      return bookmarks.some((bm: any) => Math.floor(bm.position) === pageIndex);
    } catch (err) {
      console.warn('[BookmarkManager] Ошибка проверки статуса страницы:', err);
      return false;
    }
  }

  public async toggleBookmark(bookPath: string, pageIndex: number): Promise<boolean> {
    try {
      const apiClient = this.getApiClient();
      const response = await apiClient.getBookmarks(bookPath);
      const bookmarks = response.bookmarks || [];
      const existing = bookmarks.find((bm: any) => Math.floor(bm.position) === pageIndex);
      if (existing) {
        await apiClient.deleteBookmark(existing.id);
        ToastService.getInstance().show('Закладка удалена', 'info');
        return false;
      } else {
        await apiClient.saveBookmark({
          bookPath: bookPath,
          position: pageIndex,
          text: `Страница ${pageIndex + 1}`
        });
        ToastService.getInstance().show('Закладка успешно сохранена', 'success');
        return true;
      }
    } catch (err) {
      console.error('[BookmarkManager] Не удалось переключить закладку:', err);
      ToastService.getInstance().show('Ошибка при изменении закладки', 'error');
      return false;
    }
  }
}
