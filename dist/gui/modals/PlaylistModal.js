import { ContextMenu } from '../menu/ContextMenu.js';
import { ToastService } from '../components/ToastService.js';
export class PlaylistModal {
    constructor(playlistTracks, playbackManager, playlistStore, musicStore, clearModal) {
        this.playlistTracks = playlistTracks;
        this.playbackManager = playbackManager;
        this.playlistStore = playlistStore;
        this.musicStore = musicStore;
        this.clearModal = clearModal;
        this.modalElement = null;
        this.draggedRow = null;
        this.unsubscribeFromStore = null;
        this.currentGeneratedCoverUrl = null;
        this.coverContainer = null;
        this.placeholderIcon = null;
        this.coverImgElement = null;
        this.durationTimerId = null;
        this.headerDurationElement = null;
        this.autoCenterTimerId = null;
        this.contextMenu = new ContextMenu();
    }
    open() {
        this.close();
        this.modalElement = document.createElement('div');
        this.modalElement.className =
            'modal active album-details-modal playlist-modal-custom';
        const modalContent = document.createElement('div');
        modalContent.className = 'modal-content';
        const header = this.createHeader();
        const body = document.createElement('div');
        body.className = 'modal-body';
        body.appendChild(this.createBodyContent());
        body.addEventListener('scroll', () => {
            this.scheduleAutoCenter();
        });
        const footer = this.createFooter();
        modalContent.append(header, body, footer);
        this.modalElement.appendChild(modalContent);
        document.body.appendChild(this.modalElement);
        this.updateCoverArt();
        this.updateHeaderDuration();
        this.scrollToCurrentTrack('auto');
        this.durationTimerId = window.setInterval(() => {
            this.updateHeaderDuration();
        }, 1000);
        this.unsubscribeFromStore = this.musicStore.subscribe(() => {
            const bodyContainer = this.modalElement?.querySelector('.modal-body');
            if (bodyContainer) {
                bodyContainer.replaceChildren(this.createBodyContent());
            }
            this.updateCoverArt();
            this.updateHeaderDuration();
            this.scrollToCurrentTrack('smooth');
        });
        this.modalElement.addEventListener('click', (e) => {
            if (e.target === this.modalElement) {
                this.close();
            }
        });
    }
    close() {
        this.contextMenu.close();
        if (this.autoCenterTimerId !== null) {
            window.clearTimeout(this.autoCenterTimerId);
            this.autoCenterTimerId = null;
        }
        if (this.durationTimerId !== null) {
            window.clearInterval(this.durationTimerId);
            this.durationTimerId = null;
        }
        if (this.currentGeneratedCoverUrl) {
            URL.revokeObjectURL(this.currentGeneratedCoverUrl);
            this.currentGeneratedCoverUrl = null;
        }
        if (this.unsubscribeFromStore) {
            this.unsubscribeFromStore();
            this.unsubscribeFromStore = null;
        }
        const existingModal = document.querySelector('.playlist-modal-custom');
        if (existingModal && existingModal.parentNode) {
            existingModal.parentNode.removeChild(existingModal);
        }
        this.modalElement = null;
        this.coverContainer = null;
        this.placeholderIcon = null;
        this.coverImgElement = null;
        this.headerDurationElement = null;
    }
    scheduleAutoCenter() {
        if (this.autoCenterTimerId !== null) {
            window.clearTimeout(this.autoCenterTimerId);
        }
        this.autoCenterTimerId = window.setTimeout(() => {
            this.autoCenterTimerId = null;
            this.scrollToCurrentTrack('smooth');
        }, 5000);
    }
    scrollToCurrentTrack(behavior = 'smooth') {
        if (!this.modalElement)
            return;
        const bodyContainer = this.modalElement.querySelector('.modal-body');
        const currentRow = bodyContainer?.querySelector('.track-table-row.current');
        if (!bodyContainer || !currentRow)
            return;
        const targetTop = currentRow.offsetTop -
            bodyContainer.offsetTop -
            bodyContainer.clientHeight / 2 +
            currentRow.clientHeight / 2;
        bodyContainer.scrollTo({
            top: Math.max(0, targetTop),
            behavior,
        });
    }
    createHeader() {
        const headerElement = document.createElement('div');
        headerElement.className = 'modal-header album-modal-custom-header';
        this.coverContainer = document.createElement('div');
        this.coverContainer.className = 'album-modal-cover-left';
        this.placeholderIcon = document.createElement('div');
        this.placeholderIcon.className = 'album-modal-cover-placeholder';
        this.placeholderIcon.innerHTML = `
    <svg width="32" height="32" viewBox="0 0 24 24" fill="none"
    stroke="var(--yellow)" stroke-width="2" stroke-linecap="round"
    stroke-linejoin="round">
    <line x1="8" y1="6" x2="21" y2="6"></line>
    <line x1="8" y1="12" x2="21" y2="12"></line>
    <line x1="8" y1="18" x2="21" y2="18"></line>
    <line x1="3" y1="6" x2="3.01" y2="6"></line>
    <line x1="3" y1="12" x2="3.01" y2="12"></line>
    <line x1="3" y1="18" x2="3.01" y2="18"></line>
    </svg>
    `;
        this.coverContainer.appendChild(this.placeholderIcon);
        this.coverImgElement = document.createElement('img');
        this.coverImgElement.className = 'album-modal-dynamic-cover-img';
        this.coverImgElement.style.display = 'none';
        this.coverContainer.appendChild(this.coverImgElement);
        const rightInfoContainer = document.createElement('div');
        rightInfoContainer.className = 'album-modal-info-right';
        this.headerDurationElement = document.createElement('div');
        this.headerDurationElement.className = 'album-modal-artist-name';
        const countElement = document.createElement('div');
        countElement.className = 'album-modal-album-title';
        countElement.textContent = `${this.playlistTracks.length} композиций`;
        rightInfoContainer.append(this.headerDurationElement, countElement);
        const closeButton = document.createElement('button');
        closeButton.className = 'modal-close';
        closeButton.innerHTML = '×';
        closeButton.addEventListener('click', () => this.close());
        headerElement.append(this.coverContainer, rightInfoContainer, closeButton);
        return headerElement;
    }
    updateHeaderDuration() {
        if (!this.headerDurationElement)
            return;
        const totalSeconds = this.playlistTracks.reduce((sum, track) => sum + (track.duration || 0), 0);
        const currentTrack = this.musicStore.getCurrentTrack();
        let elapsedPlaylistSeconds = 0;
        let currentTrackText = '';
        if (currentTrack) {
            const activeIndex = this.playlistTracks.findIndex((t) => t.filePath === currentTrack.filePath);
            if (activeIndex >= 0) {
                for (let i = 0; i < activeIndex; i++) {
                    elapsedPlaylistSeconds += this.playlistTracks[i].duration || 0;
                }
                const timeline = window.app?.player?.timeline;
                const currentTrackElapsed = timeline ? timeline.getElapsedSeconds() : 0;
                elapsedPlaylistSeconds += currentTrackElapsed;
                const trackElapsedStr = this.formatTime(currentTrackElapsed);
                const trackTotalStr = this.formatTime(currentTrack.duration || 0);
                currentTrackText = `${trackElapsedStr} / `;
            }
        }
        const elapsedStr = this.formatTotalDuration(elapsedPlaylistSeconds);
        const totalStr = this.formatTotalDuration(totalSeconds);
        this.headerDurationElement.textContent =
            `${currentTrackText} ${elapsedStr} / ${totalStr}`;
    }
    formatTotalDuration(totalSeconds) {
        if (isNaN(totalSeconds) || totalSeconds <= 0) {
            return '0:00';
        }
        const hours = Math.floor(totalSeconds / 3600);
        const mins = Math.floor((totalSeconds % 3600) / 60);
        const secs = Math.floor(totalSeconds % 60);
        const secsStr = secs < 10 ? `0${secs}` : String(secs);
        if (hours > 0) {
            const minsStr = mins < 10 ? `0${mins}` : String(mins);
            return `${hours}:${minsStr}:${secsStr}`;
        }
        return `${mins}:${secsStr}`;
    }
    async updateCoverArt() {
        if (!this.coverContainer || !this.placeholderIcon || !this.coverImgElement) {
            return;
        }
        let trackForCover = null;
        const currentTrack = this.musicStore.getCurrentTrack();
        if (currentTrack && this.playlistTracks.some(t => t.filePath === currentTrack.filePath)) {
            trackForCover = currentTrack;
        }
        else if (this.playlistTracks.length > 0) {
            trackForCover = this.playlistTracks[0];
        }
        if (!trackForCover) {
            this.showPlaceholder();
            return;
        }
        try {
            const blob = await this.musicStore.getAlbumArtBlob(trackForCover.album, trackForCover.artist);
            if (!this.modalElement)
                return;
            if (blob && blob.size > 0) {
                if (this.currentGeneratedCoverUrl) {
                    URL.revokeObjectURL(this.currentGeneratedCoverUrl);
                }
                const forcedBlob = new Blob([blob], { type: 'image/jpeg' });
                const url = URL.createObjectURL(forcedBlob);
                this.currentGeneratedCoverUrl = url;
                this.coverImgElement.src = url;
                this.coverImgElement.style.display = 'block';
                this.placeholderIcon.style.display = 'none';
            }
            else {
                this.showPlaceholder();
            }
        }
        catch (error) {
            console.warn('Failed to load cover art for playlist:', error);
            this.showPlaceholder();
        }
    }
    showPlaceholder() {
        if (this.coverImgElement) {
            this.coverImgElement.style.display = 'none';
            this.coverImgElement.src = '';
        }
        if (this.placeholderIcon) {
            this.placeholderIcon.style.display = 'flex';
        }
    }
    createBodyContent() {
        const tableContainer = document.createElement('div');
        tableContainer.className =
            'album-tracks-table playlist-tracks-grouped-table';
        const currentTrack = this.musicStore.getCurrentTrack();
        this.playlistTracks.forEach((track, globalIndex) => {
            const row = document.createElement('div');
            row.className = 'track-table-row';
            if (currentTrack && currentTrack.filePath === track.filePath) {
                row.classList.add('current');
            }
            row.draggable = true;
            row.dataset.index = String(globalIndex);
            const leftSection = document.createElement('div');
            leftSection.className = 'track-row-left';
            const dragMarker = document.createElement('span');
            dragMarker.className = 'track-drag-marker';
            const svgNs = 'http://w3.org';
            const vectorRoot = document.createElementNS(svgNs, 'svg');
            vectorRoot.setAttribute('width', '14');
            vectorRoot.setAttribute('height', '14');
            vectorRoot.setAttribute('viewBox', '0 0 24 24');
            vectorRoot.setAttribute('fill', 'none');
            vectorRoot.setAttribute('stroke', 'currentColor');
            vectorRoot.setAttribute('stroke-width', '2');
            const points = [
                { cx: 9, cy: 5 },
                { cx: 15, cy: 5 },
                { cx: 9, cy: 12 },
                { cx: 15, cy: 12 },
                { cx: 9, cy: 19 },
                { cx: 15, cy: 19 },
            ];
            points.forEach((p) => {
                const circle = document.createElementNS(svgNs, 'circle');
                circle.setAttribute('cx', String(p.cx));
                circle.setAttribute('cy', String(p.cy));
                circle.setAttribute('r', '1');
                vectorRoot.appendChild(circle);
            });
            dragMarker.appendChild(vectorRoot);
            const numberElement = document.createElement('span');
            numberElement.className = 'track-table-number';
            numberElement.textContent = String(globalIndex + 1);
            const nameElement = document.createElement('span');
            nameElement.className = 'track-table-name';
            const artistLabel = track.artist || 'Unknown Artist';
            const titleLabel = track.title || 'Unknown Track';
            nameElement.textContent = `${artistLabel} — ${titleLabel}`;
            leftSection.append(dragMarker, numberElement, nameElement);
            const rightSection = document.createElement('div');
            rightSection.className = 'track-row-right';
            const durationElement = document.createElement('span');
            durationElement.className = 'track-table-duration';
            durationElement.textContent = this.formatTime(track.duration);
            rightSection.appendChild(durationElement);
            row.append(leftSection, rightSection);
            row.addEventListener('click', (e) => {
                if (e.target.closest('.track-drag-marker'))
                    return;
                this.playbackManager.playMusic(track, this.playlistTracks);
            });
            row.addEventListener('contextmenu', (e) => {
                this.contextMenu.show(e, [
                    {
                        label: 'Удалить из плейлиста',
                        isDanger: true,
                        action: async () => {
                            await this.removeTrack(track);
                        },
                    },
                ]);
            });
            this.setupDragAndDropEvents(row, tableContainer);
            tableContainer.appendChild(row);
        });
        return tableContainer;
    }
    async removeTrack(trackToRemove) {
        const index = this.playlistTracks.findIndex((t) => t.filePath === trackToRemove.filePath);
        if (index < 0)
            return;
        this.playlistTracks.splice(index, 1);
        const activeName = this.playlistStore.getActivePlaylistName();
        if (activeName) {
            this.playlistStore.removeTrackFromPlaylist(activeName, trackToRemove.filePath);
            await this.playlistStore.syncWithServer(activeName);
        }
        this.playbackManager.removeTrackFromPlaylist(trackToRemove.filePath, this.playlistTracks);
        if (this.playlistTracks.length === 0) {
            this.close();
            return;
        }
        const countElement = this.modalElement?.querySelector('.album-modal-album-title');
        if (countElement) {
            countElement.textContent = `${this.playlistTracks.length} композиций`;
        }
        this.updateCoverArt();
        this.updateHeaderDuration();
        const bodyContainer = this.modalElement?.querySelector('.modal-body');
        if (bodyContainer) {
            bodyContainer.replaceChildren(this.createBodyContent());
        }
    }
    createFooter() {
        const footerElement = document.createElement('div');
        footerElement.className = 'modal-album-actions album-modal-custom-footer playlist-modal-footer';
        const leftActionsGroup = document.createElement('div');
        leftActionsGroup.className = 'playlist-footer-left-actions';
        const shuffleBtn = document.createElement('button');
        shuffleBtn.className = 'playlist-shuffle-btn';
        shuffleBtn.innerHTML = `
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="2" stroke-linecap="round"
    stroke-linejoin="round">
    <polyline points="16 3 21 3 21 8"></polyline>
    <line x1="4" y1="20" x2="21" y2="3"></line>
    <polyline points="21 16 21 21 16 21"></polyline>
    <line x1="15" y1="15" x2="21" y2="21"></line>
    <line x1="4" y1="4" x2="9" y2="9"></line>
    </svg>
    <span>Перемешать</span>
    `;
        shuffleBtn.addEventListener('click', async () => {
            const activeName = this.playlistStore.getActivePlaylistName();
            if (!activeName || this.playlistTracks.length < 2)
                return;
            const ok = await this.musicStore.apiClient.shufflePlaylist(activeName);
            if (!ok)
                return;
            const updated = await this.musicStore.apiClient.getPlaylist(activeName);
            if (!updated?.tracks)
                return;
            const newTracks = [];
            for (const item of updated.tracks) {
                const meta = this.musicStore.getTrack(item.file_path);
                if (meta) {
                    newTracks.push(meta);
                }
            }
            this.playlistTracks.splice(0, this.playlistTracks.length, ...newTracks);
            this.playlistStore.clearPlaylist(activeName);
            this.playlistStore.addTracksToPlaylist(activeName, this.playlistTracks.map((t) => t.filePath));
            this.playbackManager.updatePlaylistOrder(this.playlistTracks);
            this.updateCoverArt();
            this.updateHeaderDuration();
            const bodyContainer = this.modalElement?.querySelector('.modal-body');
            if (bodyContainer) {
                bodyContainer.replaceChildren(this.createBodyContent());
            }
        });
        const waveBtn = document.createElement('button');
        waveBtn.className = 'playlist-wave-btn';
        waveBtn.innerHTML = `
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="2" stroke-linecap="round"
    stroke-linejoin="round">
    <path d="M2 12h2l3-7 4 14 4-10 3 5h4"></path>
    </svg>
    <span>Волна</span>
    `;
        waveBtn.addEventListener('click', async () => {
            if (waveBtn.disabled)
                return;
            waveBtn.disabled = true;
            try {
                const nextPath = await this.musicStore.apiClient.playNextWaveTrack();
                if (!nextPath) {
                    ToastService.getInstance().show('Не удалось подобрать трек по волне', 'error');
                    return;
                }
                const norm = (p) => p.replace(/\\/g, '/').replace(/\/+/g, '/').toLowerCase();
                const nextMeta = this.musicStore
                    .getAllTracks()
                    .find((t) => norm(t.filePath) === norm(nextPath));
                if (!nextMeta) {
                    ToastService.getInstance().show('Подобранный трек не найден в медиатеке', 'error');
                    return;
                }
                const activeName = this.playlistStore.getActivePlaylistName() || 'Избранное';
                if (!this.playlistStore.getPlaylist(activeName)) {
                    this.playlistStore.createPlaylist(activeName);
                }
                if (!this.playlistTracks.some((t) => norm(t.filePath) === norm(nextMeta.filePath))) {
                    this.playlistTracks.push(nextMeta);
                }
                if (!this.playlistStore.playlistHasTrack(activeName, nextMeta.filePath)) {
                    this.playlistStore.addTrackToPlaylist(activeName, nextMeta.filePath);
                    await this.playlistStore.syncWithServer(activeName);
                }
                this.musicStore.setCurrentTrack(nextMeta);
                this.playbackManager.updatePlaylistOrder(this.playlistTracks);
                const countElement = this.modalElement?.querySelector('.album-modal-album-title');
                if (countElement) {
                    countElement.textContent = `${this.playlistTracks.length} композиций`;
                }
                this.updateCoverArt();
                this.updateHeaderDuration();
                const bodyContainer = this.modalElement?.querySelector('.modal-body');
                if (bodyContainer) {
                    bodyContainer.replaceChildren(this.createBodyContent());
                }
                this.scrollToCurrentTrack('smooth');
                ToastService.getInstance().show(`Волна: ${nextMeta.artist} — ${nextMeta.title}`, 'success');
            }
            finally {
                waveBtn.disabled = false;
            }
        });
        leftActionsGroup.append(shuffleBtn, waveBtn);
        const clearAllBtn = document.createElement('button');
        clearAllBtn.className = 'modal-delete-album-btn dynamic-clear-playlist-btn';
        clearAllBtn.innerHTML = `
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="2" stroke-linecap="round"
    stroke-linejoin="round">
    <circle cx="12" cy="12" r="10"></circle>
    <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line>
    </svg>
    <span>Очистить</span>
    `;
        clearAllBtn.addEventListener('click', async () => {
            const confirmed = await this.clearModal.show();
            if (confirmed) {
                const activeName = this.playlistStore.getActivePlaylistName();
                this.playlistStore.clearPlaylist(activeName);
                this.playlistTracks.length = 0;
                await this.playbackManager.stop();
                this.close();
            }
        });
        footerElement.append(leftActionsGroup, clearAllBtn);
        return footerElement;
    }
    groupTracksByArtist(tracks) {
        const map = new Map();
        tracks.forEach((track) => {
            const artist = track.artist || 'Unknown Artist';
            if (!map.has(artist)) {
                map.set(artist, []);
            }
            map.get(artist).push(track);
        });
        return map;
    }
    setupDragAndDropEvents(row, container) {
        row.addEventListener('dragstart', (e) => {
            this.draggedRow = row;
            row.classList.add('dragging');
            if (e.dataTransfer) {
                e.dataTransfer.effectAllowed = 'move';
            }
        });
        row.addEventListener('dragend', () => {
            if (this.draggedRow) {
                this.draggedRow.classList.remove('dragging');
                this.draggedRow = null;
            }
            container.querySelectorAll('.track-table-row').forEach((r) => {
                r.classList.remove('drag-over-above', 'drag-over-below');
            });
        });
        row.addEventListener('dragover', (e) => {
            e.preventDefault();
            if (!this.draggedRow || this.draggedRow === row)
                return;
            const bounding = row.getBoundingClientRect();
            const offset = e.clientY - bounding.top;
            if (offset < bounding.height / 2) {
                row.classList.add('drag-over-above');
                row.classList.remove('drag-over-below');
            }
            else {
                row.classList.add('drag-over-below');
                row.classList.remove('drag-over-above');
            }
        });
        row.addEventListener('dragleave', () => {
            row.classList.remove('drag-over-above', 'drag-over-below');
        });
        row.addEventListener('drop', async (e) => {
            e.preventDefault();
            if (!this.draggedRow || this.draggedRow === row)
                return;
            const bounding = row.getBoundingClientRect();
            const offset = e.clientY - bounding.top;
            const fromIndex = parseInt(this.draggedRow.dataset.index);
            let toIndex = parseInt(row.dataset.index);
            if (offset >= bounding.height / 2) {
                toIndex += 1;
            }
            if (fromIndex < toIndex) {
                toIndex -= 1;
            }
            const [movedTrack] = this.playlistTracks.splice(fromIndex, 1);
            this.playlistTracks.splice(toIndex, 0, movedTrack);
            const activeName = this.playlistStore.getActivePlaylistName();
            this.playlistStore.clearPlaylist(activeName);
            const paths = this.playlistTracks.map((t) => t.filePath);
            this.playlistStore.addTracksToPlaylist(activeName, paths);
            this.playbackManager.updatePlaylistOrder(this.playlistTracks);
            const contentWrapper = container.parentNode;
            if (contentWrapper) {
                contentWrapper.replaceChildren(this.createBodyContent());
            }
            await this.playlistStore.syncWithServer(activeName);
        });
    }
    formatTime(seconds) {
        if (isNaN(seconds) || seconds < 0) {
            return '0:00';
        }
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return mins + ':' + (secs < 10 ? '0' : '') + secs;
    }
}
//# sourceMappingURL=PlaylistModal.js.map