import { BaseApiClient } from './BaseApiClient.js';
import { BookLibrary } from '../entities/book/BookLibrary.js';

export interface BookAuthor {
  author: string;
  count: number;
}

export interface BookEntry {
  id: number;
  path: string;
  title: string;
  author: string;
  genre: string;
  lang: string;
  sequence: string;
  seq_number: number;
  has_cover: boolean;
}

export interface BookTocItem {
  index: number;
  depth: number;
  title: string;
  charOffset: number;
}

export interface AuthorInfo {
  name: string;
  full_name: string;
  birth_year?: number | null;
  death_year?: number | null;
  photo_url?: string | null;
  photo_base64?: string | null;
  photo_mime?: string | null;
  biography?: string | null;
  books: BookEntry[];
}

export interface BookmarkEntry {
  id: number;
  bookPath: string;
  position: number;
  text: string;
  created?: string;
  updated?: string;
}

export interface BookScanStatus {
  scanning: boolean;
  finished: boolean;
  scanResult: 'ok' | 'error' | 'unknown';
  total: number;
  processed: number;
  progress: number;
}

export class BookApiClient extends BaseApiClient<unknown> {

  constructor() {
    super('api/books');
  }

  public async getAllBooksFromDb(): Promise<{ success: boolean; books: BookEntry[] }> {
    const response = await this.request<{ success: boolean; books: BookEntry[] }>('api/books', {
      method: 'GET'
    });
    return response.data;
  }

  public async getBookToc(path: string): Promise<BookTocItem[]> {
    try {
      const response = await this.request<{
        success: boolean;
        toc: BookTocItem[];
      }>(`api/books/toc?path=${encodeURIComponent(path)}`, {
        method: 'GET',
      });
      if (!response.data?.success) return [];
      return response.data.toc ?? [];
    } catch (error) {
      console.error('[BookApiClient] getBookToc failed:', error);
      return [];
    }
  }

  public async getBookmarks(bookPath: string): Promise<{ success: boolean; bookmarks: BookmarkEntry[] }> {
    const response = await this.request<{ success: boolean; bookmarks: BookmarkEntry[] }>(
    `api/bookmarks?bookPath=${encodeURIComponent(bookPath)}`,
    { method: 'GET' }
    );
    return response.data;
  }

  public async saveBookmark(payload: { bookPath: string; position: number; text: string }): Promise<void> {
    await this.request('api/bookmarks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public async deleteBookmark(id: number): Promise<void> {
    await this.request(`api/bookmarks?id=${id}`, { method: 'DELETE' });
  }

  public async listBooks(path: string = '/mnt/books'): Promise<BookLibrary> {
    try {
      const response = await this.request<unknown>('api/books/list', {
        method: 'POST',
        body: JSON.stringify({ path }),
      });
      return BookLibrary.fromJson(response.data);
    } catch (error) {
      console.error('❌ [BookApiClient] listBooks failed:', error);
      return new BookLibrary({ items: [], path, success: false });
    }
  }

  public async getBookContent(path: string): Promise<string | null> {
    try {
      const response = await this.request<{ success: boolean; content: string }>('api/books/content', {
        method: 'POST',
        body: JSON.stringify({ path }),
      });
      if (!response.data?.success) return null;
      return response.data.content ?? null;
    } catch (error) {
      console.error(error);
      return null;
    }
  }

  public async getBookMeta(path: string): Promise<{
    title?: string;
    author?: string;
    pages?: number;
    format?: string;
  } | null> {
    try {
      const response = await this.request<{
        success: boolean;
        data: {
          title?: string;
          author?: string;
          pages?: number;
          format?: string;
        };
      }>('api/books/meta', {
        method: 'POST',
        body: JSON.stringify({ path }),
      });
      if (!response.data?.success) return null;
      return response.data.data ?? null;
    } catch (error) {
      console.error(error);
      return null;
    }
  }

  public async saveProgress(path: string, position: number): Promise<boolean> {
    try {
      const response = await this.request<{ success: boolean }>('api/books/progress', {
        method: 'POST',
        body: JSON.stringify({ path, position }),
      });
      return response.status === 200 && (response.data?.success ?? false);
    } catch (error) {
      console.error(error);
      return false;
    }
  }

  public async getProgress(path: string): Promise<number | null> {
    try {
      const response = await this.request<{
        success: boolean;
        position: number;
      }>('api/books/progress', {
        method: 'POST',
        body: JSON.stringify({ path }),
      });
      if (!response.data?.success) return null;
      return response.data.position ?? null;
    } catch (error) {
      console.error(error);
      return null;
    }
  }

  public async getAuthors(): Promise<BookAuthor[]> {
    try {
      const response = await this.request<{
        success: boolean;
        authors: BookAuthor[];
      }>('api/books/authors', { method: 'GET' });
      if (!response.data?.success) return [];
      return response.data.authors ?? [];
    } catch (error) {
      console.error('[BookApiClient] getAuthors failed:', error);
      return [];
    }
  }

  public async getBooksByAuthor(author: string): Promise<BookEntry[]> {
    try {
      const response = await this.request<{
        success: boolean;
        books: BookEntry[];
      }>(`api/books/by-author?author=${encodeURIComponent(author)}`, { method: 'GET' });
      if (!response.data?.success) return [];
      return response.data.books ?? [];
    } catch (error) {
      console.error('[BookApiClient] getBooksByAuthor failed:', error);
      return [];
    }
  }

  public async getAuthorInfo(author: string): Promise<AuthorInfo | null> {
    try {
      const response = await this.request<{
        success: boolean;
        data: AuthorInfo;
      }>(`api/books/author-info?name=${encodeURIComponent(author)}`, { method: 'GET' });
      if (!response.data?.success || !response.data.data) return null;
      return response.data.data;
    } catch (error) {
      console.warn('[BookApiClient] getAuthorInfo unavailable, fallback:', error);
      return null;
    }
  }

  public async getBookCover(path: string): Promise<Blob | null> {
    try {
      const response = await fetch(this.buildUrl(`api/books/cover?path=${encodeURIComponent(path)}`), { method: 'GET' });
      if (!response.ok) return null;
      return await response.blob();
    } catch (error) {
      console.error(`[BookApiClient] getBookCover failed for ${path}:`, error);
      return null;
    }
  }

  public async startLibraryScan(directory?: string): Promise<boolean> {
    try {
      const body = directory ? JSON.stringify({ dir: directory }) : '{}';
      const response = await this.request<{ success: boolean; scanning?: boolean }>(
      'api/books/scan',
      { method: 'POST', body },
      );
      if (response.status !== 200) return false;
      return response.data?.success === true;
    } catch (error) {
      console.error('[BookApiClient] startLibraryScan failed:', error);
      return false;
    }
  }

  public async getLibraryScanStatus(): Promise<BookScanStatus | null> {
    try {
      const response = await this.request<any>('api/books/scan/status', {
        method: 'GET',
      });
      const data = response.data ?? {};
      return {
        scanning: !!data.scanning,
        finished: !!data.finished,
        scanResult:
        data.scan_result === 'ok' || data.scan_result === 'error'
        ? data.scan_result
        : 'unknown',
        total: typeof data.total === 'number' ? data.total : 0,
        processed: typeof data.processed === 'number' ? data.processed : 0,
        progress: typeof data.progress === 'number' ? data.progress : 0,
      };
    } catch (error) {
      console.error('[BookApiClient] getLibraryScanStatus failed:', error);
      return null;
    }
  }
}
