import { Config } from '../config/Config.js';
import { MusicApiClient } from '../api/MusicApiClient.js';
import { VideoApiClient } from '../api/VideoApiClient.js';
export class PlaybackManager {
    constructor(mediaPlayer, musicStore, videoStore, playlistStore) {
        this.mediaPlayer = mediaPlayer;
        this.musicStore = musicStore;
        this.videoStore = videoStore;
        this.playlistStore = playlistStore;
        this.currentType = 'none';
        this.pollingIntervalId = null;
        this.backgroundSyncIntervalId = null;
        this.isAudioPaused = false;
        this.currentVideoPath = '';
        this.currentPlaylist = [];
        this.currentTrackIndex = -1;
        this.serverPlaylistLength = 0;
        this.ignoreServerTrackUntil = 0;
        this.isAdvancing = false;
        this.trackEndHandled = false;
        this.isWaveMode = false;
        this.isFetchingWave = false;
        this.musicApiClient = new MusicApiClient();
        this.videoApiClient = new VideoApiClient();
    }
    startBackgroundSync() {
        if (this.backgroundSyncIntervalId) {
            clearTimeout(this.backgroundSyncIntervalId);
            this.backgroundSyncIntervalId = null;
        }
        let isChecking = false;
        const checkServerPlayback = async () => {
            if (this.currentType !== 'none' || isChecking) {
                this.backgroundSyncIntervalId = window.setTimeout(checkServerPlayback, 2000);
                return;
            }
            isChecking = true;
            try {
                const [videoStatus, musicStatus, audioTimeStatus] = await Promise.all([
                    this.videoApiClient.getVideoStatus(''),
                    this.musicApiClient.getPlaybackState(),
                    this.musicApiClient.getAudioTimeInfo(),
                ]);
                if (this.currentType !== 'none') {
                    return;
                }
                if (videoStatus &&
                    (videoStatus.playing === true ||
                        videoStatus.isPlaying === true ||
                        videoStatus.paused === true)) {
                    const videoPath = videoStatus.path || videoStatus.currentFile || '';
                    const videoFileName = videoPath.split('/').pop() || 'Видео-трансляция';
                    this.currentType = 'video';
                    this.currentVideoPath = videoPath;
                    this.trackEndHandled = false;
                    this.mediaPlayer.setVisibility(true);
                    this.mediaPlayer.updateMediaInfo(videoFileName, 'Видео-трансляция', videoPath, 'video');
                    this.mediaPlayer.setPlayState(!videoStatus.paused);
                    this.startPolling(videoPath);
                    return;
                }
                const audioMetrics = musicStatus?.data || musicStatus;
                const timeMetrics = audioTimeStatus?.data || audioTimeStatus || {};
                if (audioMetrics) {
                    const restored = await this.tryRestoreAudioFromMetrics(musicStatus, audioMetrics, timeMetrics);
                    if (restored) {
                        return;
                    }
                }
            }
            catch (error) {
                console.warn(error);
            }
            finally {
                isChecking = false;
                this.backgroundSyncIntervalId = window.setTimeout(checkServerPlayback, 2000);
            }
        };
        this.backgroundSyncIntervalId = window.setTimeout(checkServerPlayback, 1000);
    }
    async tryRestoreAudioFromMetrics(musicStatus, audioMetrics, timeMetrics) {
        const trackPath = audioMetrics?.currentTrackPath ||
            audioMetrics?.current_track_path ||
            audioMetrics?.currentTrack ||
            audioMetrics?.current_track ||
            audioMetrics?.currentFile ||
            audioMetrics?.current_file ||
            audioMetrics?.filePath ||
            audioMetrics?.file_path ||
            audioMetrics?.path ||
            musicStatus?.currentTrackPath ||
            musicStatus?.current_track ||
            '';
        const rawPlaying = audioMetrics?.isPlaying ??
            audioMetrics?.is_playing ??
            audioMetrics?.playing;
        const rawPaused = audioMetrics?.paused ?? audioMetrics?.is_paused;
        const rawState = typeof audioMetrics?.state === 'string'
            ? audioMetrics.state.toLowerCase()
            : '';
        const rawTrackCount = typeof audioMetrics?.trackCount === 'number'
            ? audioMetrics.trackCount
            : typeof audioMetrics?.track_count === 'number'
                ? audioMetrics.track_count
                : undefined;
        if (rawState === 'stopped' ||
            rawState === 'idle' ||
            rawTrackCount === 0 ||
            (rawPlaying === false && rawPaused !== true)) {
            return false;
        }
        const isPlaying = typeof rawPlaying === 'boolean'
            ? rawPlaying
            : typeof rawPaused === 'boolean'
                ? !rawPaused
                : false;
        const currentIndex = typeof audioMetrics?.currentIndex === 'number'
            ? audioMetrics.currentIndex
            : typeof audioMetrics?.current_index === 'number'
                ? audioMetrics.current_index
                : -1;
        const currentTime = audioMetrics?.currentTime ??
            audioMetrics?.current_time ??
            audioMetrics?.position ??
            timeMetrics.currentTime ??
            timeMetrics.current_time ??
            timeMetrics.position ??
            0;
        const hasActiveServerAudio = isPlaying || rawPaused === true;
        if (!hasActiveServerAudio) {
            return false;
        }
        const norm = (p) => p.replace(/\\/g, '/').replace(/\/+/g, '/').toLowerCase();
        let track = trackPath
            ? this.musicStore
                .getAllTracks()
                .find((t) => norm(t.filePath) === norm(trackPath))
            : undefined;
        if (!track && currentIndex >= 0) {
            await this.syncPlaylistsFromServer();
            const activeName = this.playlistStore.getActivePlaylistName();
            const activeTracks = activeName && this.playlistStore.getPlaylist(activeName)
                ? this.playlistStore.getPlaylistTracks(activeName)
                : [];
            if (currentIndex < activeTracks.length) {
                track = activeTracks[currentIndex];
            }
            else {
                for (const plName of this.playlistStore.getPlaylistNames()) {
                    const plTracks = this.playlistStore.getPlaylistTracks(plName);
                    if (currentIndex < plTracks.length) {
                        track = plTracks[currentIndex];
                        this.playlistStore.setActivePlaylistName(plName);
                        break;
                    }
                }
            }
        }
        const duration = audioMetrics?.duration ??
            audioMetrics?.totalTime ??
            audioMetrics?.total_time ??
            timeMetrics.duration ??
            timeMetrics.totalTime ??
            timeMetrics.total_time ??
            track?.duration ??
            0;
        if (!track) {
            return false;
        }
        await this.hydratePlaylistFromServerForTrack(track);
        if (this.currentType !== 'none') {
            return false;
        }
        this.currentType = 'music';
        this.isAudioPaused = !isPlaying;
        this.trackEndHandled = false;
        this.serverPlaylistLength =
            typeof rawTrackCount === 'number' && rawTrackCount > 0
                ? rawTrackCount
                : this.currentPlaylist.length;
        this.musicStore.setCurrentTrack(track);
        this.mediaPlayer.setVisibility(true);
        this.mediaPlayer.updateMediaInfo(track.title, track.artist, undefined, 'music', track.album);
        this.mediaPlayer.setPlayState(isPlaying);
        this.mediaPlayer.updateProgress(currentTime, duration);
        this.startPolling(track.filePath);
        return true;
    }
    async syncPlaylistsFromServer() {
        const norm = (p) => p.replace(/\\/g, '/').replace(/\/+/g, '/').toLowerCase();
        try {
            const playlists = await this.musicApiClient.getPlaylists();
            for (const pl of playlists) {
                if (!this.playlistStore.getPlaylist(pl.name)) {
                    this.playlistStore.createPlaylist(pl.name);
                }
                const full = await this.musicApiClient.getPlaylist(pl.name);
                if (!full?.tracks)
                    continue;
                const paths = full.tracks.map((t) => t.file_path);
                this.playlistStore.clearPlaylist(pl.name);
                const validPaths = [];
                for (const p of paths) {
                    const meta = this.musicStore
                        .getAllTracks()
                        .find((t) => norm(t.filePath) === norm(p));
                    if (meta) {
                        validPaths.push(meta.filePath);
                    }
                }
                if (validPaths.length > 0) {
                    this.playlistStore.addTracksToPlaylist(pl.name, validPaths);
                }
            }
        }
        catch (error) {
            console.warn(error);
        }
    }
    async hydratePlaylistFromServerForTrack(track) {
        const norm = (p) => p.replace(/\\/g, '/').replace(/\/+/g, '/').toLowerCase();
        const target = norm(track.filePath);
        try {
            const playlists = await this.musicApiClient.getPlaylists();
            for (const pl of playlists) {
                const full = await this.musicApiClient.getPlaylist(pl.name);
                if (!full?.tracks)
                    continue;
                const paths = full.tracks.map((t) => t.file_path);
                const idx = paths.findIndex((p) => norm(p) === target);
                if (idx < 0)
                    continue;
                const tracks = [];
                for (const p of paths) {
                    const meta = this.musicStore
                        .getAllTracks()
                        .find((t) => norm(t.filePath) === norm(p));
                    if (meta)
                        tracks.push(meta);
                }
                if (tracks.length === 0)
                    continue;
                const realIndex = tracks.findIndex((t) => norm(t.filePath) === target);
                if (realIndex < 0)
                    continue;
                if (!this.playlistStore.getPlaylist(pl.name)) {
                    this.playlistStore.createPlaylist(pl.name);
                }
                this.playlistStore.clearPlaylist(pl.name);
                this.playlistStore.addTracksToPlaylist(pl.name, tracks.map((t) => t.filePath));
                this.playlistStore.setActivePlaylistName(pl.name);
                this.currentPlaylist = tracks;
                this.currentTrackIndex = realIndex;
                return;
            }
        }
        catch (error) {
            console.warn(error);
        }
        this.currentPlaylist = [track];
        this.currentTrackIndex = 0;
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
        this.ignoreServerTrackUntil = Date.now() + 2000;
        if (playlistContext.length === 0 &&
            this.currentType === 'music' &&
            this.currentPlaylist.some((t) => t.filePath === track.filePath)) {
            playlistContext = this.currentPlaylist;
        }
        const isSameContext = playlistContext.length > 0 &&
            this.currentPlaylist.length === playlistContext.length &&
            this.currentPlaylist[0]?.filePath === playlistContext[0]?.filePath;
        if (!isSameContext) {
            this.isWaveMode = false;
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
            this.serverPlaylistLength = this.currentPlaylist.length;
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
                return this.playMusic(track, []);
            }
            this.currentTrackIndex = newIndex;
            this.mediaPlayer.updateMediaInfo(track.title, track.artist, undefined, 'music', track.album);
            this.musicStore.setCurrentTrack(track);
            let isSuccess = false;
            if (newIndex >= this.serverPlaylistLength) {
                const paths = this.currentPlaylist.map((t) => t.filePath);
                isSuccess = await this.musicApiClient.playAudioPlaylist(paths, this.currentTrackIndex);
                if (isSuccess) {
                    this.serverPlaylistLength = paths.length;
                }
            }
            else {
                isSuccess = await this.musicApiClient.changeAudioTrackByIndex(this.currentTrackIndex);
            }
            if (isSuccess) {
                this.isAudioPaused = false;
                this.mediaPlayer.setPlayState(true);
            }
            void this.ensureWaveBuffer();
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
        this.isWaveMode = false;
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
        if (this.backgroundSyncIntervalId) {
            clearTimeout(this.backgroundSyncIntervalId);
            this.backgroundSyncIntervalId = null;
        }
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
                if (!responseData && this.currentType !== 'none') {
                    this.stopCurrentPlayback();
                    return;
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
                        const rawState = typeof metrics.state === 'string'
                            ? metrics.state.toLowerCase()
                            : '';
                        const rawTrackCount = typeof metrics.trackCount === 'number'
                            ? metrics.trackCount
                            : typeof metrics.track_count === 'number'
                                ? metrics.track_count
                                : undefined;
                        const isStoppedOnServer = rawState === 'stopped' ||
                            rawState === 'idle' ||
                            rawTrackCount === 0 ||
                            (rawPlaying === false && rawPaused !== true);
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
                        const norm = (p) => p.replace(/\\/g, '/').replace(/\/+/g, '/').toLowerCase();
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
                        if (Date.now() >= this.ignoreServerTrackUntil &&
                            typeof rawTrackPath === 'string' &&
                            rawTrackPath.length > 0) {
                            const targetNorm = norm(rawTrackPath);
                            const foundIdx = this.currentPlaylist.findIndex((t) => norm(t.filePath) === targetNorm);
                            if (foundIdx >= 0 && foundIdx !== this.currentTrackIndex) {
                                nextIndex = foundIdx;
                                nextTrack = this.currentPlaylist[foundIdx];
                            }
                            else if (foundIdx < 0) {
                                const storeTrack = this.musicStore
                                    .getAllTracks()
                                    .find((t) => norm(t.filePath) === targetNorm);
                                if (storeTrack) {
                                    await this.hydratePlaylistFromServerForTrack(storeTrack);
                                    nextTrack = storeTrack;
                                    nextIndex = this.currentTrackIndex;
                                }
                            }
                        }
                        if (nextTrack && nextIndex >= 0) {
                            this.currentTrackIndex = nextIndex;
                            this.trackEndHandled = false;
                            this.musicStore.setCurrentTrack(nextTrack);
                            this.mediaPlayer.updateMediaInfo(nextTrack.title, nextTrack.artist, undefined, 'music', nextTrack.album);
                            void this.ensureWaveBuffer();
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
        const activeName = this.playlistStore.getActivePlaylistName();
        if (activeName) {
            void this.playlistStore.syncWithServer(activeName);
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
    isWaveActive() {
        return this.isWaveMode;
    }
    async startWave() {
        if (this.isFetchingWave) {
            return [];
        }
        this.isFetchingWave = true;
        try {
            const currentTrack = this.currentType === 'music'
                ? this.musicStore.getCurrentTrack()
                : null;
            const waveData = await this.musicApiClient.fetchWaveTracks({
                count: 12,
                seedTrack: currentTrack?.filePath || '',
                append: false,
            });
            if (!waveData || waveData.tracks.length === 0) {
                return [];
            }
            const norm = (p) => p.replace(/\\/g, '/').replace(/\/+/g, '/').toLowerCase();
            const allTracks = this.musicStore.getAllTracks();
            const waveTracks = [];
            for (const path of waveData.tracks) {
                const found = allTracks.find((t) => norm(t.filePath) === norm(path));
                if (found) {
                    waveTracks.push(found);
                }
            }
            if (waveTracks.length === 0) {
                return [];
            }
            const activeName = this.playlistStore.getActivePlaylistName() || 'Избранное';
            if (!this.playlistStore.getPlaylist(activeName)) {
                this.playlistStore.createPlaylist(activeName);
            }
            this.playlistStore.clearPlaylist(activeName);
            this.playlistStore.addTracksToPlaylist(activeName, waveTracks.map((t) => t.filePath));
            await this.playlistStore.syncWithServer(activeName);
            const startTrack = currentTrack &&
                waveTracks.some((t) => norm(t.filePath) === norm(currentTrack.filePath))
                ? waveTracks.find((t) => norm(t.filePath) === norm(currentTrack.filePath))
                : waveTracks[0];
            const startIndex = waveTracks.findIndex((t) => norm(t.filePath) === norm(startTrack.filePath));
            this.stopCurrentPlayback();
            this.isWaveMode = true;
            this.currentType = 'music';
            this.isAudioPaused = false;
            this.currentPlaylist = waveTracks;
            this.currentTrackIndex = startIndex >= 0 ? startIndex : 0;
            this.serverPlaylistLength = waveTracks.length;
            this.mediaPlayer.setVisibility(true);
            this.mediaPlayer.updateMediaInfo(startTrack.title, startTrack.artist, undefined, 'music', startTrack.album);
            this.musicStore.setCurrentTrack(startTrack);
            const ok = await this.musicApiClient.playAudioPlaylist(waveTracks.map((t) => t.filePath), this.currentTrackIndex);
            if (ok) {
                this.mediaPlayer.setPlayState(true);
            }
            this.startPolling(startTrack.filePath);
            return waveTracks;
        }
        finally {
            this.isFetchingWave = false;
        }
    }
    async ensureWaveBuffer() {
        if (!this.isWaveMode || this.isFetchingWave) {
            return;
        }
        const remaining = this.currentPlaylist.length - 1 - this.currentTrackIndex;
        if (remaining > 2) {
            return;
        }
        this.isFetchingWave = true;
        try {
            const tailTrack = this.currentPlaylist[this.currentPlaylist.length - 1] ||
                this.musicStore.getCurrentTrack();
            if (!tailTrack) {
                return;
            }
            const waveData = await this.musicApiClient.fetchWaveTracks({
                count: 8,
                seedTrack: tailTrack.filePath,
                exclude: this.currentPlaylist.map((t) => t.filePath),
                append: true,
            });
            if (!waveData || waveData.tracks.length === 0) {
                return;
            }
            const norm = (p) => p.replace(/\\/g, '/').replace(/\/+/g, '/').toLowerCase();
            const allTracks = this.musicStore.getAllTracks();
            const existingSet = new Set(this.currentPlaylist.map((t) => norm(t.filePath)));
            const added = [];
            for (const path of waveData.tracks) {
                const meta = allTracks.find((t) => norm(t.filePath) === norm(path));
                if (meta && !existingSet.has(norm(meta.filePath))) {
                    existingSet.add(norm(meta.filePath));
                    added.push(meta);
                }
            }
            if (added.length === 0) {
                return;
            }
            this.currentPlaylist.push(...added);
            const activeName = this.playlistStore.getActivePlaylistName() || 'Избранное';
            if (this.playlistStore.getPlaylist(activeName)) {
                this.playlistStore.addTracksToPlaylist(activeName, added.map((t) => t.filePath));
                await this.playlistStore.syncWithServer(activeName);
                this.serverPlaylistLength = this.currentPlaylist.length;
            }
            this.musicStore.setCurrentTrack(this.musicStore.getCurrentTrack());
        }
        finally {
            this.isFetchingWave = false;
        }
    }
}
//# sourceMappingURL=PlaybackManager.js.map