import { BaseApiClient } from './BaseApiClient.js';
import { Metadata } from '../entities/music/Metadata.js';
export class MusicApiClient extends BaseApiClient {
    constructor() {
        super('api/music');
    }
    async getAllTracks() {
        try {
            const response = await this.request('api/music/list');
            const data = response.data;
            if (!data.success) {
                throw new Error(data.error || 'Failed to fetch tracks');
            }
            const tracks = [];
            for (const file of data.files) {
                try {
                    tracks.push(Metadata.fromJson(file));
                }
                catch (error) {
                    console.warn(error);
                }
            }
            return tracks;
        }
        catch (error) {
            console.error(error);
            throw error;
        }
    }
    async getTracksByArtist(artist) {
        try {
            const path = `api/music/tracks/artist/${encodeURIComponent(artist)}`;
            const response = await this.request(path);
            const data = response.data;
            if (!data.success) {
                throw new Error(data.error || 'Failed to fetch tracks by artist');
            }
            return data.tracks.map((track) => Metadata.fromJson(track));
        }
        catch (error) {
            console.error(error);
            throw error;
        }
    }
    async getTracksByAlbum(album, artist) {
        try {
            let path = `api/music/tracks/album/${encodeURIComponent(album)}`;
            if (artist) {
                path += `?artist=${encodeURIComponent(artist)}`;
            }
            const response = await this.request(path);
            const data = response.data;
            if (!data.success) {
                throw new Error(data.error || 'Failed to fetch tracks by album');
            }
            return data.tracks.map((track) => Metadata.fromJson(track));
        }
        catch (error) {
            console.error(error);
            throw error;
        }
    }
    async getArtists() {
        try {
            const response = await this.request('api/music/artists');
            const data = response.data;
            if (!data.success) {
                throw new Error(data.error || 'Failed to fetch artists');
            }
            return data.artists || [];
        }
        catch (error) {
            console.error(error);
            throw error;
        }
    }
    async getAlbums(artist) {
        try {
            let path = 'api/music/albums';
            if (artist) {
                path += `?artist=${encodeURIComponent(artist)}`;
            }
            const response = await this.request(path);
            const data = response.data;
            if (!data.success) {
                throw new Error(data.error || 'Failed to fetch albums');
            }
            return data.albums || [];
        }
        catch (error) {
            console.error(error);
            throw error;
        }
    }
    async getAlbumsPaginated(page = 1, pageSize = 20, artist) {
        try {
            let path = `api/music/albums/paginated?page=${page}&pageSize=${pageSize}`;
            if (artist) {
                path += `&artist=${encodeURIComponent(artist)}`;
            }
            const response = await this.request(path);
            const data = response.data;
            if (!data.success) {
                throw new Error(data.error || 'Failed to fetch albums');
            }
            return {
                albums: data.albums || [],
                pagination: data.pagination || {},
            };
        }
        catch (error) {
            console.error(error);
            throw error;
        }
    }
    async forceRescan(directory) {
        try {
            let path = 'api/music/remove-missing';
            if (directory) {
                path += `?dir=${encodeURIComponent(directory)}`;
            }
            const response = await this.request(path, {
                method: 'POST',
            });
            const data = response.data;
            if (!data.success) {
                throw new Error(data.error || 'Failed to rescan');
            }
        }
        catch (error) {
            console.error(error);
            throw error;
        }
    }
    async validatePlaylists() {
        try {
            const response = await this.request('api/music/validate-playlists', { method: 'POST' });
            const data = response.data;
            if (!data.success) {
                throw new Error(data.error || 'Failed to validate playlists');
            }
        }
        catch (error) {
            console.error(error);
            throw error;
        }
    }
    async updateTrackTags(payload) {
        try {
            const response = await this.request('api/music/update-tags', {
                method: 'POST',
                body: JSON.stringify(payload),
            });
            return response && response.status === 200;
        }
        catch (error) {
            console.error('Failed to update track tags via API:', error);
            return false;
        }
    }
    async getDatabaseStats() {
        try {
            const response = await this.request('api/music/stats');
            return response.data;
        }
        catch (error) {
            console.error('Failed to fetch database statistics:', error);
            return null;
        }
    }
    async playAudioPlaylist(trackPaths, index = 0) {
        const cleanPaths = trackPaths.map((path) => path.replace(/\\/g, '/'));
        const response = await this.request('api/audio/playlist', {
            method: 'POST',
            body: JSON.stringify({ tracks: cleanPaths, index }),
        });
        return response && response.status === 200;
    }
    async changeAudioTrackByIndex(index) {
        try {
            const response = await this.request('api/audio/index', {
                method: 'POST',
                body: JSON.stringify({ index }),
            });
            return response && response.status === 200;
        }
        catch (error) {
            console.error(`Failed to change track to index ${index}:`, error);
            return false;
        }
    }
    async playAudioFile(trackPath) {
        try {
            const cleanPath = trackPath.replace(/\\/g, '/');
            const requestBody = JSON.stringify({ path: cleanPath });
            const response = await this.request('api/audio/file', {
                method: 'POST',
                body: requestBody,
            });
            if (!response || !response.data)
                return false;
            const rawData = response.data;
            return !!(rawData.success || rawData.status === 'success');
        }
        catch (error) {
            console.error(error);
            return false;
        }
    }
    async getAlbumArtBlob(album, artist) {
        try {
            const baseUrl = this.buildUrl('api/music/albumart/by-album');
            const query = `?album=${encodeURIComponent(album)}&artist=${encodeURIComponent(artist)}`;
            const response = await fetch(`${baseUrl}${query}`, {
                method: 'GET',
            });
            if (!response.ok)
                return null;
            return await response.blob();
        }
        catch (error) {
            console.error(error);
            return null;
        }
    }
    async toggleAudioPlayback(isPaused) {
        try {
            const endpoint = isPaused ? 'api/audio/play' : 'api/audio/pause';
            const response = await this.request(endpoint, {
                method: 'POST',
            });
            return response.data.success;
        }
        catch (error) {
            console.error(error);
            return false;
        }
    }
    async stopAudioPlayback() {
        try {
            const response = await this.request('api/audio/stop', {
                method: 'POST',
            });
            return response.data.success;
        }
        catch (error) {
            console.error(error);
            return false;
        }
    }
    async getAudioTimeInfo() {
        try {
            const response = await this.request('api/audio/time', {
                method: 'GET',
            });
            return response.data;
        }
        catch (error) {
            console.error(error);
            return null;
        }
    }
    async getPlaybackState() {
        try {
            const response = await this.request('api/audio/state', {
                method: 'GET',
            });
            return response.data;
        }
        catch (error) {
            console.error(error);
            return null;
        }
    }
    async seekAudioPlayback(position) {
        try {
            const response = await this.request('api/audio/seek', {
                method: 'POST',
                body: JSON.stringify({ position }),
            });
            return response && response.status === 200;
        }
        catch (error) {
            console.error(error);
            return false;
        }
    }
    async deleteAlbum(album, artist) {
        try {
            const response = await this.request('api/music/delete-album', {
                method: 'POST',
                body: JSON.stringify({ album, artist }),
            });
            if (!response || !response.data)
                return false;
            if (response.data.success === false)
                return false;
            if (response.data.errorCount !== undefined &&
                response.data.errorCount > 0) {
                return false;
            }
            return true;
        }
        catch (error) {
            console.error(error);
            return false;
        }
    }
    async getPlaylists() {
        try {
            const url = this.buildUrl('api/playlists');
            const response = await fetch(url, { method: 'GET' });
            if (!response.ok)
                return [];
            const data = await response.json();
            return data?.playlists || [];
        }
        catch (error) {
            console.warn('Failed to fetch playlists:', error);
            return [];
        }
    }
    async getPlaylist(name) {
        try {
            const url = this.buildUrl(`api/playlists/${encodeURIComponent(name)}`);
            const response = await fetch(url, { method: 'GET' });
            if (response.status === 404)
                return null;
            if (!response.ok)
                return null;
            const data = await response.json();
            return data?.playlist || null;
        }
        catch (error) {
            console.warn(`Failed to fetch playlist "${name}":`, error);
            return null;
        }
    }
    async savePlaylist(name, tracks) {
        try {
            const cleanPaths = tracks.map((path) => path.replace(/\\/g, '/'));
            const encodedName = encodeURIComponent(name);
            const updateResponse = await fetch(this.buildUrl(`api/playlists/${encodedName}`), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tracks: cleanPaths }),
            });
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
        }
        catch (error) {
            console.error(`Failed to save playlist "${name}":`, error);
            return false;
        }
    }
    async deletePlaylist(name) {
        try {
            const url = this.buildUrl(`api/playlists/${encodeURIComponent(name)}`);
            const response = await fetch(url, { method: 'DELETE' });
            return response.ok;
        }
        catch (error) {
            console.error(`Failed to delete playlist "${name}":`, error);
            return false;
        }
    }
    async startLibraryScan(directory) {
        try {
            const body = directory ? JSON.stringify({ dir: directory }) : '{}';
            const response = await this.request('api/music/scan', { method: 'POST', body });
            return response.status === 200 && (response.data?.success ?? false);
        }
        catch (error) {
            console.error('[MusicApiClient] startLibraryScan failed:', error);
            return false;
        }
    }
    async getScanStatus() {
        try {
            const response = await this.request('api/music/scan/status', {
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
            console.error('[MusicApiClient] getScanStatus failed:', error);
            return null;
        }
    }
    async shufflePlaylist(name) {
        try {
            const url = this.buildUrl(`api/playlists/${encodeURIComponent(name)}/shuffle`);
            const response = await fetch(url, { method: 'POST' });
            return response.ok;
        }
        catch (error) {
            console.error(`Failed to shuffle playlist "${name}":`, error);
            return false;
        }
    }
    async playNextWaveTrack() {
        try {
            const response = await this.request('api/audio/wave/next', { method: 'POST' });
            if (response.status === 200 && response.data?.success && response.data.next_track) {
                return response.data.next_track;
            }
            return null;
        }
        catch (error) {
            console.error('[MusicApiClient] playNextWaveTrack failed:', error);
            return null;
        }
    }
    async fetchWaveTracks(options = {}) {
        try {
            const response = await this.request('api/audio/wave/next', {
                method: 'POST',
                body: JSON.stringify({
                    count: options.count ?? 12,
                    seed_track: options.seedTrack ?? '',
                    exclude: options.exclude ?? [],
                    append: options.append ?? false,
                }),
            });
            if (response.status === 200 &&
                response.data?.success &&
                Array.isArray(response.data.tracks)) {
                return {
                    seedTrack: response.data.seed_track || '',
                    tracks: response.data.tracks,
                };
            }
            return null;
        }
        catch (error) {
            console.error('[MusicApiClient] fetchWaveTracks failed:', error);
            return null;
        }
    }
    async startEmbeddingIndex() {
        try {
            const response = await this.request('api/music/embeddings/index', { method: 'POST', body: '{}' });
            return response.status === 200 && (response.data?.success ?? false);
        }
        catch (error) {
            console.error('[MusicApiClient] startEmbeddingIndex failed:', error);
            return false;
        }
    }
    async getEmbeddingIndexStatus() {
        try {
            const response = await this.request('api/music/embeddings/status', {
                method: 'GET',
            });
            const data = response.data ?? {};
            return {
                indexing: !!data.indexing,
                finished: !!data.finished,
                indexResult: data.index_result === 'ok' || data.index_result === 'error'
                    ? data.index_result
                    : 'unknown',
                total: typeof data.total === 'number' ? data.total : 0,
                processed: typeof data.processed === 'number' ? data.processed : 0,
                progress: typeof data.progress === 'number' ? data.progress : 0,
            };
        }
        catch (error) {
            console.error('[MusicApiClient] getEmbeddingIndexStatus failed:', error);
            return null;
        }
    }
}
//# sourceMappingURL=MusicApiClient.js.map