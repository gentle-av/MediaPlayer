import { BaseApiClient } from './BaseApiClient.js';
import { Metadata } from '../entities/music/Metadata.js';

export interface MusicListResponse {
  success: boolean;
  error?: string;
  files: Array<{
    title?: string;
    artist?: string;
    album?: string;
    duration?: number;
    track?: number;
    year?: number;
    genre?: string;
    path: string;
  }>;
}

export interface TracksResponse {
  success: boolean;
  error?: string;
  tracks: Array<{
    title?: string;
    artist?: string;
    album?: string;
    duration?: number;
    track?: number;
    year?: number;
    genre?: string;
    path: string;
  }>;
}

export interface ArtistsResponse {
  success: boolean;
  error?: string;
  artists: string[];
}

export interface AlbumItem {
  album: string;
  artist: string;
  year: number;
}

export interface AlbumsResponse {
  success: boolean;
  error?: string;
  albums: AlbumItem[];
}

export interface PaginatedAlbumsResponse {
  success: boolean;
  error?: string;
  albums: AlbumItem[];
  pagination: {
    currentPage: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface ActionResponse {
  success: boolean;
  error?: string;
}

export class MusicApiClient extends BaseApiClient<unknown> {

  constructor() {
    super('api/music');
  }

  public async getAllTracks(): Promise<Metadata[]> {
    try {
      const response = await this.request<MusicListResponse>('api/music/list');
      const data = response.data;
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch tracks');
      }
      const tracks: Metadata[] = [];
      for (const file of data.files) {
        try {
          tracks.push(Metadata.fromJson(file));
        } catch (error) {
          console.warn(error);
        }
      }
      return tracks;
    } catch (error) {
      console.error(error);
      throw error;
    }
  }

  public async getTracksByArtist(artist: string): Promise<Metadata[]> {
    try {
      const path = `api/music/tracks/artist/${encodeURIComponent(artist)}`;
      const response = await this.request<TracksResponse>(path);
      const data = response.data;
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch tracks by artist');
      }
      return data.tracks.map((track) => Metadata.fromJson(track));
    } catch (error) {
      console.error(error);
      throw error;
    }
  }

  public async getTracksByAlbum(
  album: string,
  artist?: string,
  ): Promise<Metadata[]> {
    try {
      let path = `api/music/tracks/album/${encodeURIComponent(album)}`;
      if (artist) {
        path += `?artist=${encodeURIComponent(artist)}`;
      }
      const response = await this.request<TracksResponse>(path);
      const data = response.data;
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch tracks by album');
      }
      return data.tracks.map((track) => Metadata.fromJson(track));
    } catch (error) {
      console.error(error);
      throw error;
    }
  }

  public async getArtists(): Promise<string[]> {
    try {
      const response = await this.request<ArtistsResponse>('api/music/artists');
      const data = response.data;
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch artists');
      }
      return data.artists || [];
    } catch (error) {
      console.error(error);
      throw error;
    }
  }

  public async getAlbums(artist?: string): Promise<AlbumItem[]> {
    try {
      let path = 'api/music/albums';
      if (artist) {
        path += `?artist=${encodeURIComponent(artist)}`;
      }
      const response = await this.request<AlbumsResponse>(path);
      const data = response.data;
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch albums');
      }
      return data.albums || [];
    } catch (error) {
      console.error(error);
      throw error;
    }
  }

  public async getAlbumsPaginated(
  page: number = 1,
  pageSize: number = 20,
  artist?: string,
  ): Promise<{
    albums: AlbumItem[];
    pagination: PaginatedAlbumsResponse['pagination'] | Record<string, never>;
  }> {
    try {
      let path = `api/music/albums/paginated?page=${page}&pageSize=${pageSize}`;
      if (artist) {
        path += `&artist=${encodeURIComponent(artist)}`;
      }
      const response = await this.request<PaginatedAlbumsResponse>(path);
      const data = response.data;
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch albums');
      }
      return {
        albums: data.albums || [],
        pagination: data.pagination || {},
      };
    } catch (error) {
      console.error(error);
      throw error;
    }
  }

  public async forceRescan(directory?: string): Promise<void> {
    try {
      let path = 'api/music/remove-missing';
      if (directory) {
        path += `?dir=${encodeURIComponent(directory)}`;
      }
      const response = await this.request<ActionResponse>(path, {
        method: 'POST',
      });
      const data = response.data;
      if (!data.success) {
        throw new Error(data.error || 'Failed to rescan');
      }
    } catch (error) {
      console.error(error);
      throw error;
    }
  }

  public async validatePlaylists(): Promise<void> {
    try {
      const response = await this.request<ActionResponse>(
      'api/music/validate-playlists',
      { method: 'POST' },
      );
      const data = response.data;
      if (!data.success) {
        throw new Error(data.error || 'Failed to validate playlists');
      }
    } catch (error) {
      console.error(error);
      throw error;
    }
  }

  public async updateTrackTags(payload: {
    path: string;
    title?: string;
    artist?: string;
    album?: string;
    genre?: string;
    track?: number;
    year?: number;
  }): Promise<boolean> {
    try {
      const response = await this.request<any>('api/music/update-tags', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return response && response.status === 200;
    } catch (error) {
      console.error('Failed to update track tags via API:', error);
      return false;
    }
  }

  public async getDatabaseStats(): Promise<any> {
    try {
      const response = await this.request<any>('api/music/stats');
      return response.data;
    } catch (error) {
      console.error('Failed to fetch database statistics:', error);
      return null;
    }
  }

  public async playAudioPlaylist(
  trackPaths: string[],
  index: number = 0,
  ): Promise<boolean> {
    const cleanPaths = trackPaths.map((path) => path.replace(/\\/g, '/'));
    const response = await this.request<any>('api/audio/playlist', {
      method: 'POST',
      body: JSON.stringify({ tracks: cleanPaths, index }),
    });
    return response && response.status === 200;
  }

  public async changeAudioTrackByIndex(index: number): Promise<boolean> {
    try {
      const response = await this.request<any>('api/audio/index', {
        method: 'POST',
        body: JSON.stringify({ index }),
      });
      return response && response.status === 200;
    } catch (error) {
      console.error(`Failed to change track to index ${index}:`, error);
      return false;
    }
  }

  public async playAudioFile(trackPath: string): Promise<boolean> {
    try {
      const cleanPath = trackPath.replace(/\\/g, '/');
      const requestBody = JSON.stringify({ path: cleanPath });
      const response = await this.request<any>('api/audio/file', {
        method: 'POST',
        body: requestBody,
      });
      if (!response || !response.data) return false;
      const rawData = response.data;
      return !!(rawData.success || rawData.status === 'success');
    } catch (error) {
      console.error(error);
      return false;
    }
  }

  public async getAlbumArtBlob(
  album: string,
  artist: string,
  ): Promise<Blob | null> {
    try {
      const baseUrl = this.buildUrl('api/music/albumart/by-album');
      const query = `?album=${encodeURIComponent(album)}&artist=${encodeURIComponent(artist)}`;
      const response = await fetch(`${baseUrl}${query}`, {
        method: 'GET',
      });
      if (!response.ok) return null;
      return await response.blob();
    } catch (error) {
      console.error(error);
      return null;
    }
  }

  public async toggleAudioPlayback(isPaused: boolean): Promise<boolean> {
    try {
      const endpoint = isPaused ? 'api/audio/play' : 'api/audio/pause';
      const response = await this.request<ActionResponse>(endpoint, {
        method: 'POST',
      });
      return response.data.success;
    } catch (error) {
      console.error(error);
      return false;
    }
  }

  public async stopAudioPlayback(): Promise<boolean> {
    try {
      const response = await this.request<ActionResponse>('api/audio/stop', {
        method: 'POST',
      });
      return response.data.success;
    } catch (error) {
      console.error(error);
      return false;
    }
  }

  public async getAudioTimeInfo(): Promise<any> {
    try {
      const response = await this.request<any>('api/audio/time', {
        method: 'GET',
      });
      return response.data;
    } catch (error) {
      console.error(error);
      return null;
    }
  }

  public async getPlaybackState(): Promise<any> {
    try {
      const response = await this.request<any>('api/audio/state', {
        method: 'GET',
      });
      return response.data;
    } catch (error) {
      console.error(error);
      return null;
    }
  }

  public async seekAudioPlayback(position: number): Promise<boolean> {
    try {
      const response = await this.request<any>('api/audio/seek', {
        method: 'POST',
        body: JSON.stringify({ position }),
      });
      return response && response.status === 200;
    } catch (error) {
      console.error(error);
      return false;
    }
  }

  public async deleteAlbum(album: string, artist: string): Promise<boolean> {
    try {
      const response = await this.request<any>('api/music/delete-album', {
        method: 'POST',
        body: JSON.stringify({ album, artist }),
      });
      if (!response || !response.data) return false;
      if (response.data.success === false) return false;
      if (
      response.data.errorCount !== undefined &&
      response.data.errorCount > 0
      ) {
        return false;
      }
      return true;
    } catch (error) {
      console.error(error);
      return false;
    }
  }

  public async getPlaylists(): Promise<
  Array<{ name: string; track_count: number }>
  > {
    try {
      const url = this.buildUrl('api/playlists');
      const response = await fetch(url, { method: 'GET' });
      if (!response.ok) return [];
      const data = await response.json();
      return data?.playlists || [];
    } catch (error) {
      console.warn('Failed to fetch playlists:', error);
      return [];
    }
  }

  public async getPlaylist(name: string): Promise<any | null> {
    try {
      const url = this.buildUrl(`api/playlists/${encodeURIComponent(name)}`);
      const response = await fetch(url, { method: 'GET' });
      if (response.status === 404) return null;
      if (!response.ok) return null;
      const data = await response.json();
      return data?.playlist || null;
    } catch (error) {
      console.warn(`Failed to fetch playlist "${name}":`, error);
      return null;
    }
  }

  public async savePlaylist(name: string, tracks: string[]): Promise<boolean> {
    try {
      const cleanPaths = tracks.map((path) => path.replace(/\\/g, '/'));
      const encodedName = encodeURIComponent(name);
      const updateResponse = await fetch(
      this.buildUrl(`api/playlists/${encodedName}`),
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tracks: cleanPaths }),
      },
      );
      if (updateResponse.ok) {
        return true;
      }
      if (updateResponse.status === 404) {
        const createResponse = await fetch(this.buildUrl('api/playlists'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, tracks: cleanPaths }),
        });
        return createResponse.ok;
      }
      return false;
    } catch (error) {
      console.error(`Failed to save playlist "${name}":`, error);
      return false;
    }
  }

  public async deletePlaylist(name: string): Promise<boolean> {
    try {
      const url = this.buildUrl(`api/playlists/${encodeURIComponent(name)}`);
      const response = await fetch(url, { method: 'DELETE' });
      return response.ok;
    } catch (error) {
      console.error(`Failed to delete playlist "${name}":`, error);
      return false;
    }
  }

  public async startLibraryScan(directory?: string): Promise<boolean> {
    try {
      const body = directory ? JSON.stringify({ dir: directory }) : '{}';
      const response = await this.request<{ success: boolean }>(
      'api/music/scan',
      { method: 'POST', body },
      );
      return response.status === 200 && (response.data?.success ?? false);
    } catch (error) {
      console.error('[MusicApiClient] startLibraryScan failed:', error);
      return false;
    }
  }

  public async getScanStatus(): Promise<{
    scanning: boolean;
    finished: boolean;
    scanResult: 'ok' | 'error' | 'unknown';
    total: number;
    processed: number;
    progress: number;
  } | null> {
    try {
      const response = await this.request<any>('api/music/scan/status', {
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
      console.error('[MusicApiClient] getScanStatus failed:', error);
      return null;
    }
  }

  public async shufflePlaylist(name: string): Promise<boolean> {
    try {
      const url = this.buildUrl(
      `api/playlists/${encodeURIComponent(name)}/shuffle`,
      );
      const response = await fetch(url, { method: 'POST' });
      return response.ok;
    } catch (error) {
      console.error(`Failed to shuffle playlist "${name}":`, error);
      return false;
    }
  }

  public async playNextWaveTrack(): Promise<string | null> {
    try {
      const response = await this.request<{
        success: boolean;
        next_track?: string;
        error?: string;
      }>('api/audio/wave/next', { method: 'POST' });
      if (response.status === 200 && response.data?.success && response.data.next_track) {
        return response.data.next_track;
      }
      return null;
    } catch (error) {
      console.error('[MusicApiClient] playNextWaveTrack failed:', error);
      return null;
    }
  }

  public async fetchWaveTracks(options: {
    count?: number;
    seedTrack?: string;
    exclude?: string[];
    append?: boolean;
  } = {}): Promise<{ seedTrack: string; tracks: string[] } | null> {
    try {
      const response = await this.request<{
        success: boolean;
        seed_track?: string;
        tracks?: string[];
      }>('api/audio/wave/next', {
        method: 'POST',
        body: JSON.stringify({
          count: options.count ?? 12,
          seed_track: options.seedTrack ?? '',
          exclude: options.exclude ?? [],
          append: options.append ?? false,
        }),
      });
      if (
      response.status === 200 &&
      response.data?.success &&
      Array.isArray(response.data.tracks)
      ) {
        return {
          seedTrack: response.data.seed_track || '',
          tracks: response.data.tracks,
        };
      }
      return null;
    } catch (error) {
      console.error('[MusicApiClient] fetchWaveTracks failed:', error);
      return null;
    }
  }

  public async startEmbeddingIndex(): Promise<boolean> {
    try {
      const response = await this.request<{ success: boolean }>(
      'api/music/embeddings/index',
      { method: 'POST', body: '{}' },
      );
      return response.status === 200 && (response.data?.success ?? false);
    } catch (error) {
      console.error('[MusicApiClient] startEmbeddingIndex failed:', error);
      return false;
    }
  }

  public async getEmbeddingIndexStatus(): Promise<{
    indexing: boolean;
    finished: boolean;
    indexResult: 'ok' | 'error' | 'unknown';
    total: number;
    processed: number;
    progress: number;
  } | null> {
    try {
      const response = await this.request<any>('api/music/embeddings/status', {
        method: 'GET',
      });
      const data = response.data ?? {};
      return {
        indexing: !!data.indexing,
        finished: !!data.finished,
        indexResult:
        data.index_result === 'ok' || data.index_result === 'error'
        ? data.index_result
        : 'unknown',
        total: typeof data.total === 'number' ? data.total : 0,
        processed: typeof data.processed === 'number' ? data.processed : 0,
        progress: typeof data.progress === 'number' ? data.progress : 0,
      };
    } catch (error) {
      console.error('[MusicApiClient] getEmbeddingIndexStatus failed:', error);
      return null;
    }
  }
}
