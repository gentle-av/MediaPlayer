import { Config } from '../config/Config.js';
import { MusicApiClient } from '../api/MusicApiClient.js';
import { VideoApiClient } from '../api/VideoApiClient.js';
export class PlaybackManager {
    constructor(mediaPlayer, musicStore, videoStore) {
        this.mediaPlayer = mediaPlayer;
        this.musicStore = musicStore;
        this.videoStore = videoStore;
        this.currentType = 'none';
        this.pollingIntervalId = null;
        this.isAudioPaused = false;
        this.currentVideoPath = '';
        this.currentPlaylist = [];
        this.currentTrackIndex = -1;
        this.isAdvancing = false;
        this.trackEndHandled = false;
        this.musicApiClient = new MusicApiClient();
        this.videoApiClient = new VideoApiClient();
    }
    syncInitialType(type) {
        this.currentType = type;
        if (type !== 'none') {
            this.mediaPlayer.setVisibility(true);
        }
    }
    syncInitialVideoPath(path) {
        this.currentVideoPath = path;
    }
    async seek(seconds) {
        if (this.currentType === 'music') {
            await this.musicApiClient.seekAudioPlayback(seconds);
        }
        else if (this.currentType === 'video') {
            try {
                await fetch(`${Config.getConfig().baseUrl}/api/mpv/seek`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ time: Number(seconds) }),
                });
            }
            catch (error) {
                console.error(error);
            }
        }
    }
    async toggleFullscreen() {
        if (this.currentType === 'video') {
            await this.videoApiClient.toggleFullscreen();
        }
    }
    async playVideo(videoItem) {
        this.stopCurrentPlayback();
        this.currentType = 'video';
        this.currentVideoPath = videoItem.path;
        this.trackEndHandled = false;
        this.mediaPlayer.setVisibility(true);
        this.mediaPlayer.updateMediaInfo(videoItem.name, 'Video-translation', videoItem.path, 'video');
        this.mediaPlayer.setPlayState(true);
        await this.videoStore.openVideo(videoItem);
        this.startPolling(videoItem.path);
    }
    async playMusic(track, playlistContext = []) {
        this.trackEndHandled = false;
        if (playlistContext.length === 0 &&
            this.currentType === 'music' &&
            this.currentPlaylist.some((t) => t.filePath === track.filePath)) {
            playlistContext = this.currentPlaylist;
        }
        const isSameContext = playlistContext.length > 0 &&
            this.currentPlaylist.length === playlistContext.length &&
            this.currentPlaylist[0]?.filePath === playlistContext[0]?.filePath;
        if (!isSameContext) {
            this.stopCurrentPlayback();
            this.currentType = 'music';
            this.isAudioPaused = false;
            if (playlistContext.length > 0) {
                this.currentPlaylist = playlistContext;
                this.currentTrackIndex = playlistContext.findIndex((t) => t.filePath === track.filePath);
            }
            else {
                this.currentPlaylist = [track];
                this.currentTrackIndex = 0;
            }
            this.mediaPlayer.setVisibility(true);
            this.mediaPlayer.updateMediaInfo(track.title, track.artist, undefined, 'music', track.album);
            this.musicStore.setCurrentTrack(track);
            const paths = this.currentPlaylist.map((t) => t.filePath);
            const isSuccess = await this.musicApiClient.playAudioPlaylist(paths, this.currentTrackIndex);
            if (isSuccess) {
                this.mediaPlayer.setPlayState(true);
            }
            this.startPolling(track.filePath);
        }
        else {
            const newIndex = this.currentPlaylist.findIndex((t) => t.filePath === track.filePath);
            if (newIndex < 0) {
                console.warn('[PlaybackManager] Track not found in current playlist:', track.filePath);
                return this.playMusic(track, []);
            }
            this.currentTrackIndex = newIndex;
            this.mediaPlayer.updateMediaInfo(track.title, track.artist, undefined, 'music', track.album);
            this.musicStore.setCurrentTrack(track);
            const isSuccess = await this.musicApiClient.changeAudioTrackByIndex(this.currentTrackIndex);
            if (isSuccess) {
                this.isAudioPaused = false;
                this.mediaPlayer.setPlayState(true);
            }
            this.startPolling(track.filePath);
        }
    }
    async togglePlay() {
        if (this.currentType === 'music') {
            const isSuccess = await this.musicApiClient.toggleAudioPlayback(this.isAudioPaused);
            if (isSuccess) {
                this.isAudioPaused = !this.isAudioPaused;
                this.mediaPlayer.setPlayState(!this.isAudioPaused);
            }
        }
        else if (this.currentType === 'video') {
            const isSuccess = await this.videoApiClient.toggleVideoPlayback();
            if (isSuccess) {
                const status = await this.videoApiClient.getVideoStatus(this.currentVideoPath);
                if (status) {
                    this.mediaPlayer.setPlayState(!status.paused);
                }
            }
        }
    }
    async stop() {
        if (this.currentType === 'video') {
            await this.videoApiClient.closeVideo();
        }
        else if (this.currentType === 'music') {
            const playlistStore = window.app?.playlistStore;
            if (playlistStore) {
                const activePlaylistName = playlistStore.getActivePlaylistName();
                if (activePlaylistName) {
                    playlistStore.clearPlaylist(activePlaylistName);
                    this.currentPlaylist = [];
                    this.currentTrackIndex = -1;
                    await playlistStore
                        .syncWithServer(activePlaylistName)
                        .catch((err) => {
                        console.error(err);
                    });
                }
            }
            await this.musicApiClient.stopAudioPlayback();
        }
        this.stopCurrentPlayback();
    }
    playNextTrack() {
        if (this.isAdvancing) {
            return;
        }
        if (this.currentType === 'video') {
            this.seek(5).catch((error) => console.error(error));
            return;
        }
        if (this.currentType !== 'music' || this.currentPlaylist.length === 0) {
            return;
        }
        const nextIndex = this.currentTrackIndex + 1;
        if (nextIndex < this.currentPlaylist.length) {
            this.isAdvancing = true;
            this.playMusic(this.currentPlaylist[nextIndex], this.currentPlaylist)
                .catch((error) => {
                console.warn(error);
            })
                .finally(() => {
                this.isAdvancing = false;
            });
        }
    }
    playPreviousTrack() {
        if (this.currentType === 'video') {
            this.seek(-5).catch((error) => console.error(error));
            return;
        }
        if (this.currentType !== 'music' || this.currentPlaylist.length === 0) {
            return;
        }
        const prevIndex = this.currentTrackIndex - 1;
        if (prevIndex >= 0) {
            this.playMusic(this.currentPlaylist[prevIndex], this.currentPlaylist);
        }
    }
    stopCurrentPlayback() {
        if (this.pollingIntervalId) {
            clearTimeout(this.pollingIntervalId);
            this.pollingIntervalId = null;
        }
        if (this.currentType === 'music') {
            this.mediaPlayer.stopAudio();
            this.musicStore.setCurrentTrack(null);
        }
        this.currentType = 'none';
        this.currentVideoPath = '';
        this.isAudioPaused = false;
        this.trackEndHandled = false;
        this.mediaPlayer.setVisibility(false);
    }
    dispose() {
        this.stopCurrentPlayback();
    }
    handlePlaybackEnded() {
        if (this.currentType === 'video') {
            this.stopCurrentPlayback();
            void this.videoApiClient
                .closeVideo()
                .catch((error) => console.error(error));
            return true;
        }
        if (this.currentType === 'music') {
            this.playNextTrack();
        }
        return false;
    }
    startPolling(targetPath) {
        if (this.pollingIntervalId) {
            clearTimeout(this.pollingIntervalId);
            this.pollingIntervalId = null;
        }
        let isPollingTickActive = false;
        const executePollTick = async () => {
            if (this.currentType === 'none') {
                return;
            }
            if (isPollingTickActive) {
                this.pollingIntervalId = window.setTimeout(executePollTick, 1000);
                return;
            }
            isPollingTickActive = true;
            try {
                const activeType = this.currentType;
                let responseData = null;
                let timeResponse = null;
                if (activeType === 'video') {
                    responseData = await this.videoApiClient.getVideoStatus(targetPath);
                }
                else {
                    [responseData, timeResponse] = await Promise.all([
                        this.musicApiClient.getPlaybackState(),
                        this.musicApiClient.getAudioTimeInfo(),
                    ]);
                }
                if (responseData && this.currentType !== 'none') {
                    const metrics = responseData.data || responseData;
                    const timeMetrics = timeResponse?.data || timeResponse || {};
                    if (this.currentType === 'video') {
                        const isVideoAlive = metrics.playing === true ||
                            metrics.isPlaying === true ||
                            metrics.paused === true;
                        if (!isVideoAlive) {
                            this.stopCurrentPlayback();
                            return;
                        }
                    }
                    const current = metrics.currentTime ??
                        metrics.current_time ??
                        metrics.position ??
                        timeMetrics.currentTime ??
                        timeMetrics.current_time ??
                        timeMetrics.position;
                    const total = metrics.duration ??
                        metrics.totalTime ??
                        metrics.total_time ??
                        timeMetrics.duration ??
                        timeMetrics.totalTime ??
                        timeMetrics.total_time ??
                        this.currentPlaylist[this.currentTrackIndex]?.duration;
                    if (this.currentType === 'music') {
                        const rawPlaying = metrics.isPlaying ?? metrics.is_playing ?? metrics.playing;
                        const rawPaused = metrics.paused ?? metrics.is_paused;
                        const trackCount = metrics.trackCount ?? metrics.track_count ?? this.currentPlaylist.length;
                        const isStoppedOnServer = rawPlaying === false && rawPaused !== true && trackCount === 0;
                        if (isStoppedOnServer) {
                            this.stopCurrentPlayback();
                            return;
                        }
                        if (typeof rawPlaying === 'boolean' ||
                            typeof rawPaused === 'boolean') {
                            const playing = typeof rawPlaying === 'boolean' ? rawPlaying : !rawPaused;
                            this.isAudioPaused = !playing;
                            this.mediaPlayer.setPlayState(playing);
                        }
                        let nextTrack;
                        let nextIndex = -1;
                        const rawTrackPath = metrics.currentTrackPath ||
                            metrics.current_track_path ||
                            metrics.currentTrack ||
                            metrics.current_track ||
                            metrics.currentFile ||
                            metrics.current_file ||
                            metrics.filePath ||
                            metrics.file_path ||
                            responseData.currentTrackPath ||
                            responseData.currentTrack;
                        if (typeof rawTrackPath === 'string' && rawTrackPath.length > 0) {
                            const norm = (p) => p.replace(/\\/g, '/').replace(/\/+/g, '/').toLowerCase();
                            const targetNorm = norm(rawTrackPath);
                            const foundIdx = this.currentPlaylist.findIndex((t) => norm(t.filePath) === targetNorm);
                            if (foundIdx >= 0 && foundIdx !== this.currentTrackIndex) {
                                nextIndex = foundIdx;
                                nextTrack = this.currentPlaylist[foundIdx];
                            }
                        }
                        if (nextTrack && nextIndex >= 0) {
                            this.currentTrackIndex = nextIndex;
                            this.trackEndHandled = false;
                            this.musicStore.setCurrentTrack(nextTrack);
                            this.mediaPlayer.updateMediaInfo(nextTrack.title, nextTrack.artist, undefined, 'music', nextTrack.album);
                        }
                    }
                    if (current !== undefined && total !== undefined) {
                        this.mediaPlayer.updateProgress(current, total);
                        const reachedEnd = total > 0 && current >= total - 0.5;
                        if (reachedEnd && !this.trackEndHandled) {
                            this.trackEndHandled = true;
                            const fullyStopped = this.handlePlaybackEnded();
                            if (fullyStopped) {
                                return;
                            }
                        }
                    }
                    if (this.currentType === 'video' && metrics.paused !== undefined) {
                        this.mediaPlayer.setPlayState(!metrics.paused);
                    }
                }
            }
            catch (error) {
                console.warn(error);
            }
            finally {
                isPollingTickActive = false;
            }
            if (this.currentType !== 'none') {
                this.pollingIntervalId = window.setTimeout(executePollTick, 1000);
            }
        };
        this.pollingIntervalId = window.setTimeout(executePollTick, 600);
    }
    updatePlaylistOrder(newPlaylist) {
        if (this.currentType !== 'music' || newPlaylist.length === 0) {
            return;
        }
        const activeTrack = this.currentTrackIndex >= 0 &&
            this.currentTrackIndex < this.currentPlaylist.length
            ? this.currentPlaylist[this.currentTrackIndex]
            : this.musicStore.getCurrentTrack();
        this.currentPlaylist = [...newPlaylist];
        if (activeTrack) {
            const newIndex = this.currentPlaylist.findIndex((t) => t.filePath === activeTrack.filePath);
            if (newIndex >= 0) {
                this.currentTrackIndex = newIndex;
            }
        }
    }
    removeTrackFromPlaylist(filePath, updatedPlaylist) {
        if (this.currentType !== 'music') {
            return;
        }
        const activeTrack = this.currentTrackIndex >= 0 &&
            this.currentTrackIndex < this.currentPlaylist.length
            ? this.currentPlaylist[this.currentTrackIndex]
            : this.musicStore.getCurrentTrack();
        const isRemovingActive = activeTrack?.filePath === filePath;
        if (updatedPlaylist.length === 0) {
            void this.stop();
            return;
        }
        if (isRemovingActive) {
            const nextIndex = Math.min(this.currentTrackIndex, updatedPlaylist.length - 1);
            this.currentPlaylist = [];
            this.currentTrackIndex = -1;
            void this.playMusic(updatedPlaylist[nextIndex], updatedPlaylist);
            return;
        }
        this.updatePlaylistOrder(updatedPlaylist);
    }
}
//# sourceMappingURL=PlaybackManager.js.map