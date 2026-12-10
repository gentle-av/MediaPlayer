import { Config } from '../config/Config.js';
export class MelodyQuizEngine {
    constructor(musicStore, playbackManager) {
        this.musicStore = musicStore;
        this.playbackManager = playbackManager;
        this.score = 0;
        this.streak = 0;
        this.round = 0;
        this.maxRounds = 10;
        this.optionsCount = 4;
        this.snippetDuration = 10;
        this.currentQuestion = null;
        this.usedTrackPaths = new Set();
        this.audioTarget = 'client';
        this.clientAudio = null;
        this.clientStopTimerId = null;
    }
    setAudioTarget(target) {
        this.audioTarget = target;
    }
    getAudioTarget() {
        return this.audioTarget;
    }
    reset() {
        this.score = 0;
        this.streak = 0;
        this.round = 0;
        this.currentQuestion = null;
        this.usedTrackPaths.clear();
    }
    getScore() {
        return this.score;
    }
    getStreak() {
        return this.streak;
    }
    getRound() {
        return this.round;
    }
    getMaxRounds() {
        return this.maxRounds;
    }
    getSnippetDuration() {
        return this.snippetDuration;
    }
    canStart() {
        return this.musicStore.getLibrarySize() >= this.optionsCount;
    }
    async nextRound() {
        if (this.round >= this.maxRounds) {
            return null;
        }
        const allTracks = this.musicStore.getAllTracks();
        if (allTracks.length < this.optionsCount) {
            return null;
        }
        let availableTargets = allTracks.filter((t) => !this.usedTrackPaths.has(t.filePath));
        if (availableTargets.length === 0) {
            this.usedTrackPaths.clear();
            availableTargets = [...allTracks];
        }
        const targetTrack = availableTargets[Math.floor(Math.random() * availableTargets.length)];
        this.usedTrackPaths.add(targetTrack.filePath);
        const distractors = this.pickDistractors(allTracks, targetTrack);
        const options = this.shuffle([targetTrack, ...distractors]);
        const duration = targetTrack.duration || 60;
        const maxStart = Math.max(0, duration - this.snippetDuration - 5);
        const minStart = Math.min(15, maxStart * 0.2);
        const startOffsetSeconds = maxStart > minStart
            ? Math.floor(minStart + Math.random() * (maxStart - minStart))
            : 0;
        this.round += 1;
        this.currentQuestion = {
            targetTrack,
            options,
            startOffsetSeconds,
        };
        await this.playSnippet(targetTrack, startOffsetSeconds);
        return this.currentQuestion;
    }
    submitAnswer(selectedTrack, remainingTimeRatio) {
        if (!this.currentQuestion) {
            return null;
        }
        const isCorrect = selectedTrack.filePath === this.currentQuestion.targetTrack.filePath;
        let pointsEarned = 0;
        if (isCorrect) {
            this.streak += 1;
            const speedBonus = Math.round(Math.max(0, remainingTimeRatio) * 500);
            const streakMultiplier = Math.min(3, 1 + (this.streak - 1) * 0.25);
            pointsEarned = Math.round((500 + speedBonus) * streakMultiplier);
            this.score += pointsEarned;
        }
        else {
            this.streak = 0;
        }
        const result = {
            isCorrect,
            pointsEarned,
            correctTrack: this.currentQuestion.targetTrack,
            totalScore: this.score,
            streak: this.streak,
        };
        this.currentQuestion = null;
        return result;
    }
    async replaySnippet() {
        if (!this.currentQuestion)
            return;
        await this.playSnippet(this.currentQuestion.targetTrack, this.currentQuestion.startOffsetSeconds);
    }
    async stopGameAudio() {
        this.stopClientAudio();
        if (this.audioTarget === 'server') {
            await this.playbackManager.stop();
        }
    }
    async playSnippet(track, offsetSeconds) {
        if (this.audioTarget === 'client') {
            this.playClientSnippet(track, offsetSeconds);
            return;
        }
        await this.playbackManager.playMusic(track, [track]);
        if (offsetSeconds > 0) {
            window.setTimeout(() => {
                void this.playbackManager.seek(offsetSeconds);
            }, 350);
        }
    }
    playClientSnippet(track, offsetSeconds) {
        this.stopClientAudio();
        const baseUrl = Config.getConfig().baseUrl;
        const streamUrl = `${baseUrl}/api/music/stream?path=${encodeURIComponent(track.filePath)}`;
        const audio = new Audio(streamUrl);
        this.clientAudio = audio;
        audio.addEventListener('loadedmetadata', () => {
            if (offsetSeconds > 0 && offsetSeconds < audio.duration) {
                audio.currentTime = offsetSeconds;
            }
            void audio.play().catch((err) => console.warn(err));
        }, { once: true });
        audio.load();
        this.clientStopTimerId = window.setTimeout(() => {
            this.stopClientAudio();
        }, this.snippetDuration * 1000);
    }
    stopClientAudio() {
        if (this.clientStopTimerId !== null) {
            window.clearTimeout(this.clientStopTimerId);
            this.clientStopTimerId = null;
        }
        if (this.clientAudio) {
            this.clientAudio.pause();
            this.clientAudio.src = '';
            this.clientAudio = null;
        }
    }
    pickDistractors(allTracks, target) {
        const differentAlbumTracks = allTracks.filter((t) => t.filePath !== target.filePath && t.albumKey !== target.albumKey);
        const pool = differentAlbumTracks.length >= this.optionsCount - 1
            ? differentAlbumTracks
            : allTracks.filter((t) => t.filePath !== target.filePath);
        const shuffled = this.shuffle(pool);
        const picked = [];
        const usedAlbums = new Set([target.albumKey]);
        for (const candidate of shuffled) {
            if (picked.length >= this.optionsCount - 1)
                break;
            if (!usedAlbums.has(candidate.albumKey)) {
                usedAlbums.add(candidate.albumKey);
                picked.push(candidate);
            }
        }
        if (picked.length < this.optionsCount - 1) {
            for (const candidate of shuffled) {
                if (picked.length >= this.optionsCount - 1)
                    break;
                if (!picked.some((p) => p.filePath === candidate.filePath)) {
                    picked.push(candidate);
                }
            }
        }
        return picked;
    }
    shuffle(items) {
        const copy = [...items];
        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
    }
}
//# sourceMappingURL=MelodyQuizEngine.js.map