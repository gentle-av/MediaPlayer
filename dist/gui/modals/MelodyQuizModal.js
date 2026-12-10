import { MelodyQuizEngine, } from '../../core/game/MelodyQuizEngine.js';
import { Metadata } from '../../core/entities/music/Metadata.js';
import { ToastService } from '../components/ToastService.js';
export class MelodyQuizModal {
    constructor(musicStore, playbackManager) {
        this.musicStore = musicStore;
        this.playbackManager = playbackManager;
        this.modalElement = null;
        this.bodyContainer = null;
        this.scoreElement = null;
        this.roundElement = null;
        this.streakElement = null;
        this.timerFillElement = null;
        this.timerIntervalId = null;
        this.roundStartTime = 0;
        this.isAnswerLocked = false;
        this.isHardcoreMode = false;
        this.activeObjectUrls = [];
        this.engine = new MelodyQuizEngine(this.musicStore, this.playbackManager);
    }
    open() {
        if (!this.engine.canStart()) {
            ToastService.getInstance().show('Для игры нужно минимум 4 трека в медиатеке', 'info');
            return;
        }
        this.close();
        this.engine.reset();
        this.modalElement = document.createElement('div');
        this.modalElement.className = 'modal active melody-quiz-modal';
        const modalContent = document.createElement('div');
        modalContent.className = 'modal-content melody-quiz-content';
        const header = this.createHeader();
        this.bodyContainer = document.createElement('div');
        this.bodyContainer.className = 'melody-quiz-body';
        modalContent.append(header, this.bodyContainer);
        this.modalElement.appendChild(modalContent);
        document.body.appendChild(this.modalElement);
        this.renderStartScreen();
    }
    close() {
        this.stopTimer();
        this.revokeObjectUrls();
        if (this.modalElement) {
            void this.engine.stopGameAudio();
        }
        const existing = document.querySelector('.melody-quiz-modal');
        if (existing && existing.parentNode) {
            existing.parentNode.removeChild(existing);
        }
        this.modalElement = null;
        this.bodyContainer = null;
        this.scoreElement = null;
        this.roundElement = null;
        this.streakElement = null;
        this.timerFillElement = null;
    }
    createHeader() {
        const header = document.createElement('div');
        header.className = 'modal-header melody-quiz-header';
        const title = document.createElement('div');
        title.className = 'melody-quiz-title';
        title.textContent = 'Угадай мелодию';
        const stats = document.createElement('div');
        stats.className = 'melody-quiz-stats';
        this.roundElement = document.createElement('span');
        this.roundElement.className = 'melody-quiz-badge';
        this.roundElement.textContent = `0 / ${this.engine.getMaxRounds()}`;
        this.scoreElement = document.createElement('span');
        this.scoreElement.className = 'melody-quiz-badge score';
        this.scoreElement.textContent = '0 очков';
        this.streakElement = document.createElement('span');
        this.streakElement.className = 'melody-quiz-badge streak';
        this.streakElement.textContent = 'x1';
        stats.append(this.roundElement, this.scoreElement, this.streakElement);
        const closeBtn = document.createElement('button');
        closeBtn.className = 'modal-close';
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', () => this.close());
        header.append(title, stats, closeBtn);
        return header;
    }
    renderStartScreen() {
        if (!this.bodyContainer)
            return;
        this.bodyContainer.innerHTML = '';
        const intro = document.createElement('div');
        intro.className = 'melody-quiz-start';
        const desc = document.createElement('p');
        desc.className = 'melody-quiz-desc';
        desc.textContent =
            'Прозвучит 10-секундный фрагмент случайного трека из вашей медиатеки. Выберите правильный вариант как можно быстрее.';
        const targetGroup = document.createElement('div');
        targetGroup.className = 'melody-quiz-target-group';
        const clientBtn = document.createElement('button');
        clientBtn.type = 'button';
        clientBtn.className = 'melody-quiz-target-btn';
        clientBtn.textContent = 'На клиенте';
        const serverBtn = document.createElement('button');
        serverBtn.type = 'button';
        serverBtn.className = 'melody-quiz-target-btn';
        serverBtn.textContent = 'На сервере';
        const syncTargetButtons = () => {
            const current = this.engine.getAudioTarget();
            clientBtn.classList.toggle('active', current === 'client');
            serverBtn.classList.toggle('active', current === 'server');
        };
        clientBtn.addEventListener('click', () => {
            this.engine.setAudioTarget('client');
            syncTargetButtons();
        });
        serverBtn.addEventListener('click', () => {
            this.engine.setAudioTarget('server');
            syncTargetButtons();
        });
        syncTargetButtons();
        targetGroup.append(clientBtn, serverBtn);
        const modeToggle = document.createElement('label');
        modeToggle.className = 'melody-quiz-mode-toggle';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = this.isHardcoreMode;
        checkbox.addEventListener('change', () => {
            this.isHardcoreMode = checkbox.checked;
        });
        const modeLabel = document.createElement('span');
        modeLabel.textContent = 'Сложный режим (скрыть обложки альбомов)';
        modeToggle.append(checkbox, modeLabel);
        const startBtn = document.createElement('button');
        startBtn.className = 'modal-play-btn melody-quiz-start-btn';
        startBtn.textContent = 'Начать игру';
        startBtn.addEventListener('click', () => {
            void this.startNextRound();
        });
        intro.append(desc, targetGroup, modeToggle, startBtn);
        this.bodyContainer.appendChild(intro);
    }
    async startNextRound() {
        this.stopTimer();
        this.revokeObjectUrls();
        this.isAnswerLocked = false;
        const question = await this.engine.nextRound();
        if (!question) {
            await this.engine.stopGameAudio();
            this.renderGameOverScreen();
            return;
        }
        this.updateHeaderStats();
        this.renderQuestion(question);
        this.startTimer();
    }
    renderQuestion(question) {
        if (!this.bodyContainer)
            return;
        this.bodyContainer.innerHTML = '';
        const timerWrapper = document.createElement('div');
        timerWrapper.className = 'melody-quiz-timer-bar';
        this.timerFillElement = document.createElement('div');
        this.timerFillElement.className = 'melody-quiz-timer-fill';
        timerWrapper.appendChild(this.timerFillElement);
        const replayBtn = document.createElement('button');
        replayBtn.className = 'modal-add-btn melody-quiz-replay-btn';
        replayBtn.textContent = 'Повторить фрагмент';
        replayBtn.addEventListener('click', () => {
            void this.engine.replaySnippet();
        });
        const grid = document.createElement('div');
        grid.className = 'melody-quiz-options-grid';
        question.options.forEach((track) => {
            const card = this.createOptionCard(track, grid);
            grid.appendChild(card);
        });
        this.bodyContainer.append(timerWrapper, replayBtn, grid);
    }
    createOptionCard(track, grid) {
        const card = document.createElement('button');
        card.className = 'melody-quiz-option-card';
        card.dataset.filePath = track.filePath;
        const artBox = document.createElement('div');
        artBox.className = 'melody-quiz-option-art';
        if (!this.isHardcoreMode) {
            const img = document.createElement('img');
            img.className = 'melody-quiz-option-img';
            this.musicStore
                .getAlbumArtBlob(track.album, track.artist)
                .then((blob) => {
                if (blob && blob.size > 0) {
                    const url = URL.createObjectURL(blob);
                    this.activeObjectUrls.push(url);
                    img.src = url;
                    img.classList.add('visible');
                }
            })
                .catch(() => { });
            artBox.appendChild(img);
        }
        const textBox = document.createElement('div');
        textBox.className = 'melody-quiz-option-text';
        const titleEl = document.createElement('div');
        titleEl.className = 'melody-quiz-option-title';
        titleEl.textContent = track.title || 'Без названия';
        const artistEl = document.createElement('div');
        artistEl.className = 'melody-quiz-option-artist';
        artistEl.textContent = `${track.artist} — ${track.album}`;
        textBox.append(titleEl, artistEl);
        card.append(artBox, textBox);
        card.addEventListener('click', () => {
            this.handleOptionSelect(track, card, grid);
        });
        return card;
    }
    handleOptionSelect(selectedTrack, selectedCard, grid) {
        if (this.isAnswerLocked)
            return;
        this.isAnswerLocked = true;
        const durationMs = this.engine.getSnippetDuration() * 1000;
        const elapsedMs = performance.now() - this.roundStartTime;
        const remainingRatio = Math.max(0, 1 - elapsedMs / durationMs);
        this.stopTimer();
        const result = this.engine.submitAnswer(selectedTrack, remainingRatio);
        if (!result)
            return;
        this.updateHeaderStats();
        const cards = grid.querySelectorAll('.melody-quiz-option-card');
        cards.forEach((node) => {
            const el = node;
            el.classList.add('disabled');
            if (el.dataset.filePath === result.correctTrack.filePath) {
                el.classList.add('correct');
            }
        });
        if (!result.isCorrect) {
            selectedCard.classList.add('wrong');
        }
        window.setTimeout(() => {
            void this.startNextRound();
        }, 1600);
    }
    renderGameOverScreen() {
        if (!this.bodyContainer)
            return;
        this.bodyContainer.innerHTML = '';
        const summary = document.createElement('div');
        summary.className = 'melody-quiz-gameover';
        const heading = document.createElement('h3');
        heading.className = 'melody-quiz-gameover-title';
        heading.textContent = 'Игра окончена';
        const finalScore = document.createElement('div');
        finalScore.className = 'melody-quiz-final-score';
        finalScore.textContent = `Итоговый счёт: ${this.engine.getScore()} очков`;
        const restartBtn = document.createElement('button');
        restartBtn.className = 'modal-play-btn melody-quiz-start-btn';
        restartBtn.textContent = 'Сыграть ещё раз';
        restartBtn.addEventListener('click', () => {
            this.engine.reset();
            this.updateHeaderStats();
            void this.startNextRound();
        });
        summary.append(heading, finalScore, restartBtn);
        this.bodyContainer.appendChild(summary);
    }
    startTimer() {
        const durationMs = this.engine.getSnippetDuration() * 1000;
        this.roundStartTime = performance.now();
        this.timerIntervalId = window.setInterval(() => {
            const elapsed = performance.now() - this.roundStartTime;
            const remaining = Math.max(0, 1 - elapsed / durationMs);
            if (this.timerFillElement) {
                this.timerFillElement.style.width = `${remaining * 100}%`;
            }
            if (remaining <= 0) {
                this.handleTimeout();
            }
        }, 50);
    }
    handleTimeout() {
        if (this.isAnswerLocked || !this.bodyContainer)
            return;
        this.isAnswerLocked = true;
        this.stopTimer();
        const dummyTrack = new Metadata('', '', '', 0, 0, 0, '', '**timeout**.mp3');
        const result = this.engine.submitAnswer(dummyTrack, 0);
        if (!result)
            return;
        this.updateHeaderStats();
        const cards = this.bodyContainer.querySelectorAll('.melody-quiz-option-card');
        cards.forEach((node) => {
            const el = node;
            el.classList.add('disabled');
            if (el.dataset.filePath === result.correctTrack.filePath) {
                el.classList.add('correct');
            }
        });
        window.setTimeout(() => {
            void this.startNextRound();
        }, 1600);
    }
    stopTimer() {
        if (this.timerIntervalId !== null) {
            window.clearInterval(this.timerIntervalId);
            this.timerIntervalId = null;
        }
    }
    updateHeaderStats() {
        if (this.roundElement) {
            this.roundElement.textContent = `${this.engine.getRound()} / ${this.engine.getMaxRounds()}`;
        }
        if (this.scoreElement) {
            this.scoreElement.textContent = `${this.engine.getScore()} очков`;
        }
        if (this.streakElement) {
            const mult = Math.min(3, 1 + Math.max(0, this.engine.getStreak() - 1) * 0.25);
            this.streakElement.textContent = `x${mult.toFixed(2).replace(/\.00$/, '')}`;
        }
    }
    revokeObjectUrls() {
        this.activeObjectUrls.forEach((url) => URL.revokeObjectURL(url));
        this.activeObjectUrls = [];
    }
}
//# sourceMappingURL=MelodyQuizModal.js.map