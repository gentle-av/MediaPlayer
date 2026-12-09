import { AlbumControlsPanel } from '../components/AlbumControlsPanel.js';
import { ContextMenu } from '../menu/ContextMenu.js';
import { ToastService } from '../components/ToastService.js';
export class AlbumModal {
    constructor(albumName, artistName, albumTracks, playbackManager, musicStore, playlistStore, deleteAlbumModal) {
        this.albumName = albumName;
        this.artistName = artistName;
        this.albumTracks = albumTracks;
        this.playbackManager = playbackManager;
        this.musicStore = musicStore;
        this.playlistStore = playlistStore;
        this.deleteAlbumModal = deleteAlbumModal;
        this.modalElement = null;
        this.draggedRow = null;
        this.currentGeneratedCoverUrl = null;
        this.contextMenu = new ContextMenu();
    }
    open() {
        this.close();
        this.modalElement = document.createElement('div');
        this.modalElement.className = 'modal active album-details-modal';
        const modalContent = document.createElement('div');
        modalContent.className = 'modal-content';
        const header = this.createHeader();
        const body = this.createBody();
        const controlsPanel = new AlbumControlsPanel(this.albumTracks, this.playbackManager, this.playlistStore, this.musicStore, this.deleteAlbumModal, () => this.close());
        const footer = controlsPanel.render();
        modalContent.append(header, body, footer);
        this.modalElement.appendChild(modalContent);
        document.body.appendChild(this.modalElement);
        this.modalElement.addEventListener('click', (e) => {
            if (e.target === this.modalElement) {
                this.close();
            }
        });
    }
    close() {
        this.contextMenu.close();
        if (this.currentGeneratedCoverUrl) {
            URL.revokeObjectURL(this.currentGeneratedCoverUrl);
            this.currentGeneratedCoverUrl = null;
        }
        const existingModal = document.querySelector('.album-details-modal');
        if (existingModal && existingModal.parentNode) {
            existingModal.parentNode.removeChild(existingModal);
        }
        this.modalElement = null;
    }
    createHeader() {
        const headerElement = document.createElement('div');
        headerElement.className = 'modal-header album-modal-custom-header';
        const coverContainer = document.createElement('div');
        coverContainer.className = 'album-modal-cover-left';
        const placeholderIcon = document.createElement('div');
        placeholderIcon.className = 'album-modal-cover-placeholder';
        placeholderIcon.innerHTML = `
    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--yellow)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M9 18V5l12-2v13"></path>
    <circle cx="6" cy="18" r="3"></circle>
    <circle cx="18" cy="16" r="3"></circle>
    </svg>
    `;
        coverContainer.appendChild(placeholderIcon);
        if (this.albumName && this.artistName) {
            const imgElement = document.createElement('img');
            imgElement.className = 'album-modal-dynamic-cover-img';
            this.musicStore
                .getAlbumArtBlob(this.albumName, this.artistName)
                .then((blob) => {
                if (blob && blob.size > 0) {
                    const forcedBlob = new Blob([blob], { type: 'image/jpeg' });
                    const url = URL.createObjectURL(forcedBlob);
                    this.currentGeneratedCoverUrl = url;
                    imgElement.src = url;
                    placeholderIcon.style.display = 'none';
                    imgElement.style.display = 'block';
                }
            })
                .catch(() => { });
            coverContainer.appendChild(imgElement);
        }
        const rightInfoContainer = document.createElement('div');
        rightInfoContainer.className = 'album-modal-info-right';
        const artistElement = document.createElement('div');
        artistElement.className = 'album-modal-artist-name';
        artistElement.textContent = this.artistName || 'Unknown Artist';
        const albumElement = document.createElement('div');
        albumElement.className = 'album-modal-album-title';
        albumElement.textContent = this.albumName || 'Unknown Album';
        rightInfoContainer.append(artistElement, albumElement);
        const closeButton = document.createElement('button');
        closeButton.className = 'modal-close';
        closeButton.innerHTML = '×';
        closeButton.addEventListener('click', () => this.close());
        headerElement.append(coverContainer, rightInfoContainer, closeButton);
        return headerElement;
    }
    createBody() {
        const bodyElement = document.createElement('div');
        bodyElement.className = 'modal-body';
        const tableContainer = document.createElement('div');
        tableContainer.className = 'album-tracks-table';
        this.albumTracks.forEach((track, index) => {
            const row = document.createElement('div');
            row.className = 'track-table-row';
            row.draggable = true;
            row.dataset.index = String(index);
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
            numberElement.textContent = String(track.track || index + 1);
            const nameElement = document.createElement('span');
            nameElement.className = 'track-table-name';
            nameElement.textContent = track.title || 'Unknown Track';
            leftSection.append(dragMarker, numberElement, nameElement);
            const rightSection = document.createElement('div');
            rightSection.className = 'track-row-right';
            const durationElement = document.createElement('span');
            durationElement.className = 'track-table-duration';
            durationElement.textContent = this.formatTime(track.duration);
            rightSection.appendChild(durationElement);
            row.append(leftSection, rightSection);
            row.addEventListener('click', async (e) => {
                if (e.target.closest('.track-drag-marker'))
                    return;
                this.playlistStore.setActivePlaylistName('Избранное');
                if (!this.playlistStore.getPlaylist('Избранное')) {
                    this.playlistStore.createPlaylist('Избранное');
                }
                this.playlistStore.clearPlaylist('Избранное');
                const filePaths = this.albumTracks.map((t) => t.filePath);
                this.playlistStore.addTracksToPlaylist('Избранное', filePaths);
                await this.playlistStore.syncWithServer('Избранное');
                await this.playbackManager.playMusic(track, this.albumTracks);
            });
            row.addEventListener('contextmenu', (e) => {
                this.contextMenu.show(e, [
                    {
                        label: 'Добавить в плейлист',
                        action: async () => {
                            await this.addSingleTrackToPlaylist(track);
                        },
                    },
                ]);
            });
            this.setupDragAndDropEvents(row, tableContainer);
            tableContainer.appendChild(row);
        });
        bodyElement.appendChild(tableContainer);
        return bodyElement;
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
        row.addEventListener('drop', (e) => {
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
            const [movedTrack] = this.albumTracks.splice(fromIndex, 1);
            this.albumTracks.splice(toIndex, 0, movedTrack);
            if (offset < bounding.height / 2) {
                container.insertBefore(this.draggedRow, row);
            }
            else {
                container.insertBefore(this.draggedRow, row.nextSibling);
            }
            const allRows = container.querySelectorAll('.track-table-row');
            allRows.forEach((r, idx) => {
                const rowElement = r;
                rowElement.dataset.index = String(idx);
                const numberSpan = rowElement.querySelector('.track-table-number');
                if (numberSpan) {
                    const trackObj = this.albumTracks[idx];
                    numberSpan.textContent = String(trackObj.track || idx + 1);
                }
            });
        });
    }
    async addSingleTrackToPlaylist(track) {
        const activePlaylistName = this.playlistStore.getActivePlaylistName() || 'Избранное';
        if (!this.playlistStore.getPlaylist(activePlaylistName)) {
            this.playlistStore.createPlaylist(activePlaylistName);
        }
        if (this.playlistStore.playlistHasTrack(activePlaylistName, track.filePath)) {
            ToastService.getInstance().show('Трек уже есть в плейлисте', 'info');
            return;
        }
        this.playlistStore.addTrackToPlaylist(activePlaylistName, track.filePath);
        await this.playlistStore.syncWithServer(activePlaylistName);
        const updatedTracks = this.playlistStore.getPlaylistTracks(activePlaylistName);
        this.playbackManager.updatePlaylistOrder(updatedTracks);
        ToastService.getInstance().show(`Трек «${track.title}» добавлен в плейлист`, 'success');
    }
    formatTime(seconds) {
        if (isNaN(seconds) || seconds < 0) {
            return '0:00';
        }
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
    }
}
//# sourceMappingURL=AlbumModal.js.map