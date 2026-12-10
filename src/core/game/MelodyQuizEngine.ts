import { Metadata } from '../entities/music/Metadata.js';
import { MusicStore } from '../store/MusicStore.js';
import { PlaybackManager } from '../player/PlaybackManager.js';

export interface QuizQuestion {
  targetTrack: Metadata;
  options: Metadata[];
  startOffsetSeconds: number;
}

export interface QuizAnswerResult {
  isCorrect: boolean;
  pointsEarned: number;
  correctTrack: Metadata;
  totalScore: number;
  streak: number;
}

export class MelodyQuizEngine {

  private score = 0;
  private streak = 0;
  private round = 0;
  private readonly maxRounds = 10;
  private readonly optionsCount = 4;
  private readonly snippetDuration = 10;
  private currentQuestion: QuizQuestion | null = null;
  private usedTrackPaths: Set<string> = new Set();

  constructor(

  private readonly musicStore: MusicStore,

  private readonly playbackManager: PlaybackManager,
  ) {}

  public reset(): void {
    this.score = 0;
    this.streak = 0;
    this.round = 0;
    this.currentQuestion = null;
    this.usedTrackPaths.clear();
  }

  public getScore(): number {
    return this.score;
  }

  public getStreak(): number {
    return this.streak;
  }

  public getRound(): number {
    return this.round;
  }

  public getMaxRounds(): number {
    return this.maxRounds;
  }

  public getSnippetDuration(): number {
    return this.snippetDuration;
  }

  public canStart(): boolean {
    return this.musicStore.getLibrarySize() >= this.optionsCount;
  }

  public async nextRound(): Promise<QuizQuestion | null> {
    if (this.round >= this.maxRounds) {
      return null;
    }
    const allTracks = this.musicStore.getAllTracks();
    if (allTracks.length < this.optionsCount) {
      return null;
    }
    let availableTargets = allTracks.filter(
    (t) => !this.usedTrackPaths.has(t.filePath),
    );
    if (availableTargets.length === 0) {
      this.usedTrackPaths.clear();
      availableTargets = [...allTracks];
    }
    const targetTrack =
    availableTargets[Math.floor(Math.random() * availableTargets.length)];
    this.usedTrackPaths.add(targetTrack.filePath);
    const distractors = this.pickDistractors(allTracks, targetTrack);
    const options = this.shuffle([targetTrack, ...distractors]);
    const duration = targetTrack.duration || 60;
    const maxStart = Math.max(0, duration - this.snippetDuration - 5);
    const minStart = Math.min(15, maxStart * 0.2);
    const startOffsetSeconds =
    maxStart > minStart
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

  public submitAnswer(
  selectedTrack: Metadata,
  remainingTimeRatio: number,
  ): QuizAnswerResult | null {
    if (!this.currentQuestion) {
      return null;
    }
    const isCorrect =
    selectedTrack.filePath === this.currentQuestion.targetTrack.filePath;
    let pointsEarned = 0;
    if (isCorrect) {
      this.streak += 1;
      const speedBonus = Math.round(Math.max(0, remainingTimeRatio) * 500);
      const streakMultiplier = Math.min(3, 1 + (this.streak - 1) * 0.25);
      pointsEarned = Math.round((500 + speedBonus) * streakMultiplier);
      this.score += pointsEarned;
    } else {
      this.streak = 0;
    }
    const result: QuizAnswerResult = {
      isCorrect,
      pointsEarned,
      correctTrack: this.currentQuestion.targetTrack,
      totalScore: this.score,
      streak: this.streak,
    };
    this.currentQuestion = null;
    return result;
  }

  public async replaySnippet(): Promise<void> {
    if (!this.currentQuestion) return;
    await this.playSnippet(
    this.currentQuestion.targetTrack,
    this.currentQuestion.startOffsetSeconds,
    );
  }

  public async stopGameAudio(): Promise<void> {
    await this.playbackManager.stop();
  }

  private async playSnippet(
  track: Metadata,
  offsetSeconds: number,
  ): Promise<void> {
    await this.playbackManager.playMusic(track, [track]);
    if (offsetSeconds > 0) {
      window.setTimeout(() => {
        void this.playbackManager.seek(offsetSeconds);
      }, 350);
    }
  }

  private pickDistractors(
  allTracks: Metadata[],
  target: Metadata,
  ): Metadata[] {
    const differentAlbumTracks = allTracks.filter(
    (t) => t.filePath !== target.filePath && t.albumKey !== target.albumKey,
    );
    const pool =
    differentAlbumTracks.length >= this.optionsCount - 1
    ? differentAlbumTracks
    : allTracks.filter((t) => t.filePath !== target.filePath);
    const shuffled = this.shuffle(pool);
    const picked: Metadata[] = [];
    const usedAlbums = new Set<string>([target.albumKey]);
    for (const candidate of shuffled) {
      if (picked.length >= this.optionsCount - 1) break;
      if (!usedAlbums.has(candidate.albumKey)) {
        usedAlbums.add(candidate.albumKey);
        picked.push(candidate);
      }
    }
    if (picked.length < this.optionsCount - 1) {
      for (const candidate of shuffled) {
        if (picked.length >= this.optionsCount - 1) break;
        if (!picked.some((p) => p.filePath === candidate.filePath)) {
          picked.push(candidate);
        }
      }
    }
    return picked;
  }

  private shuffle<T>(items: T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
}
