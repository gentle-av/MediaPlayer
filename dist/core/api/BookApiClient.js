import { BaseApiClient } from './BaseApiClient.js';
import { BookLibrary } from '../entities/book/BookLibrary.js';
export class BookApiClient extends BaseApiClient {
    constructor() {
        super('api/books');
    }
    async getAllBooksFromDb() {
        const response = await this.request('api/books', {
            method: 'GET'
        });
        return response.data;
    }
    async getBookToc(path) {
        try {
            const response = await this.request(`api/books/toc?path=${encodeURIComponent(path)}`, {
                method: 'GET',
            });
            if (!response.data?.success)
                return [];
            return response.data.toc ?? [];
        }
        catch (error) {
            console.error('[BookApiClient] getBookToc failed:', error);
            return [];
        }
    }
    async getBookmarks(bookPath) {
        const response = await this.request(`api/bookmarks?bookPath=${encodeURIComponent(bookPath)}`, { method: 'GET' });
        return response.data;
    }
    async saveBookmark(payload) {
        await this.request('api/bookmarks', {
            method: 'POST',
            body: JSON.stringify(payload),
        });
    }
    async deleteBookmark(id) {
        await this.request(`api/bookmarks?id=${id}`, { method: 'DELETE' });
    }
    async listBooks(path = '/mnt/books') {
        try {
            const response = await this.request('api/books/list', {
                method: 'POST',
                body: JSON.stringify({ path }),
            });
            return BookLibrary.fromJson(response.data);
        }
        catch (error) {
            console.error('❌ [BookApiClient] listBooks failed:', error);
            return new BookLibrary({ items: [], path, success: false });
        }
    }
    async getBookContent(path) {
        try {
            const response = await this.request('api/books/content', {
                method: 'POST',
                body: JSON.stringify({ path }),
            });
            if (!response.data?.success)
                return null;
            return response.data.content ?? null;
        }
        catch (error) {
            console.error(error);
            return null;
        }
    }
    async getBookMeta(path) {
        try {
            const response = await this.request('api/books/meta', {
                method: 'POST',
                body: JSON.stringify({ path }),
            });
            if (!response.data?.success)
                return null;
            return response.data.data ?? null;
        }
        catch (error) {
            console.error(error);
            return null;
        }
    }
    async saveProgress(path, position) {
        try {
            const response = await this.request('api/books/progress', {
                method: 'POST',
                body: JSON.stringify({ path, position }),
            });
            return response.status === 200 && (response.data?.success ?? false);
        }
        catch (error) {
            console.error(error);
            return false;
        }
    }
    async getProgress(path) {
        try {
            const response = await this.request('api/books/progress', {
                method: 'POST',
                body: JSON.stringify({ path }),
            });
            if (!response.data?.success)
                return null;
            return response.data.position ?? null;
        }
        catch (error) {
            console.error(error);
            return null;
        }
    }
    async getAuthors() {
        try {
            const response = await this.request('api/books/authors', { method: 'GET' });
            if (!response.data?.success)
                return [];
            return response.data.authors ?? [];
        }
        catch (error) {
            console.error('[BookApiClient] getAuthors failed:', error);
            return [];
        }
    }
    async getBooksByAuthor(author) {
        try {
            const response = await this.request(`api/books/by-author?author=${encodeURIComponent(author)}`, { method: 'GET' });
            if (!response.data?.success)
                return [];
            return response.data.books ?? [];
        }
        catch (error) {
            console.error('[BookApiClient] getBooksByAuthor failed:', error);
            return [];
        }
    }
    async getAuthorInfo(author) {
        try {
            const response = await this.request(`api/books/author-info?name=${encodeURIComponent(author)}`, { method: 'GET' });
            if (!response.data?.success || !response.data.data)
                return null;
            return response.data.data;
        }
        catch (error) {
            console.warn('[BookApiClient] getAuthorInfo unavailable, fallback:', error);
            return null;
        }
    }
    async getBookCover(path) {
        try {
            const response = await fetch(this.buildUrl(`api/books/cover?path=${encodeURIComponent(path)}`), { method: 'GET' });
            if (!response.ok)
                return null;
            return await response.blob();
        }
        catch (error) {
            console.error(`[BookApiClient] getBookCover failed for ${path}:`, error);
            return null;
        }
    }
    async startLibraryScan(directory) {
        try {
            const body = directory ? JSON.stringify({ dir: directory }) : '{}';
            const response = await this.request('api/books/scan', { method: 'POST', body });
            if (response.status !== 200)
                return false;
            return response.data?.success === true;
        }
        catch (error) {
            console.error('[BookApiClient] startLibraryScan failed:', error);
            return false;
        }
    }
    async getLibraryScanStatus() {
        try {
            const response = await this.request('api/books/scan/status', {
                method: 'GET',
            });
            const data = response.data ?? {};
            return {
                scanning: !!data.scanning,
                finished: !!data.finished,
                scanResult: data.scan_result === 'ok' || data.scan_result === 'error'
                    ? data.scan_result
                    : 'unknown',
                total: typeof data.total === 'number' ? data.total : 0,
                processed: typeof data.processed === 'number' ? data.processed : 0,
                progress: typeof data.progress === 'number' ? data.progress : 0,
            };
        }
        catch (error) {
            console.error('[BookApiClient] getLibraryScanStatus failed:', error);
            return null;
        }
    }
}
//# sourceMappingURL=BookApiClient.js.map