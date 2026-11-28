import { ContextMenu } from '../menu/ContextMenu.js';
import { ConfirmModal } from '../menu/ConfirmModal.js';
import { UiStateStore } from '../../core/store/UiStateStore.js';
export class VideoContentContainer {
    constructor(videoStore, playbackManager) {
        this.videoStore = videoStore;
        this.playbackManager = playbackManager;
        this.gridElement = null;
        this.currentItems = [];
        this.renderChunkIndex = 0;
        this.chunkSize = 30;
        this.contextMenu = new ContextMenu();
        this.confirmModal = new ConfirmModal();
    }
    async render(targetElement) {
        if (!targetElement)
            return null;
        targetElement.innerHTML = '<div class="loading">⏳ Загрузка директории...</div>';
        const uiState = UiStateStore.getInstance().getState();
        const filterTerm = uiState.searchQuery;
        const activePath = uiState.currentPath;
        try {
            if (!this.videoStore.isLoaded() || this.videoStore.getCurrentPath() !== activePath) {
                await this.videoStore.loadLibrary(activePath);
            }
            if (!targetElement.isConnected)
                return null;
            targetElement.innerHTML = '';
            let allItems = this.videoStore.getItems();
            if (filterTerm) {
                allItems = this.videoStore.search(filterTerm);
            }
            if (allItems.length === 0) {
                const emptyDiv = document.createElement('div');
                emptyDiv.className = 'empty';
                emptyDiv.textContent = '📁 Папка пуста';
                targetElement.appendChild(emptyDiv);
                return null;
            }
            this.gridElement = document.createElement('div');
            this.gridElement.className = 'video-content grid-layout dynamic-video-grid';
            targetElement.appendChild(this.gridElement);
            this.currentItems = allItems;
            this.renderChunkIndex = 0;
            this.renderNextChunk(targetElement);
            return this.gridElement;
        }
        catch (error) {
            console.error('❌ Ошибка загрузки видео:', error);
            targetElement.innerHTML = '<div class="empty">❌ Ошибка загрузки списка видео</div>';
            return null;
        }
    }
    renderNextChunk(targetElement) {
        if (!this.gridElement || this.renderChunkIndex >= this.currentItems.length)
            return;
        if (!targetElement.isConnected)
            return;
        const start = this.renderChunkIndex;
        const end = Math.min(start + this.chunkSize, this.currentItems.length);
        const chunk = this.currentItems.slice(start, end);
        chunk.forEach((item) => {
            const videoCardElement = this.createVideoCardElement(item);
            videoCardElement.addEventListener('click', async (e) => {
                e.preventDefault();
                if (item.isDirectory) {
                    UiStateStore.getInstance().setCurrentPath(item.path);
                }
                else if (item.isVideo) {
                    await this.playbackManager.playVideo(item);
                }
            });
            videoCardElement.addEventListener('contextmenu', (e) => {
                this.contextMenu.show(e, [
                    {
                        label: item.isDirectory ? 'Открыть папку' : 'Воспроизвести',
                        action: async () => {
                            if (item.isDirectory) {
                                UiStateStore.getInstance().setCurrentPath(item.path);
                            }
                            else if (item.isVideo) {
                                await this.playbackManager.playVideo(item);
                            }
                        },
                    },
                    {
                        label: 'Удалить',
                        isDanger: true,
                        action: async () => {
                            const confirmDelete = await this.confirmModal.show('Подтверждение удаления', `Вы уверены, что хотите удалить "${item.name}"?`, true);
                            if (confirmDelete) {
                                await this.videoStore.removeFileSystemItem(item.path, item.isDirectory);
                                if (this.videoStore.getCurrentPath() !== '/mnt/video' &&
                                    this.videoStore.getItems().length === 0) {
                                    UiStateStore.getInstance().setCurrentPath('/mnt/video');
                                }
                                else {
                                    await this.render(targetElement);
                                }
                            }
                        },
                    },
                ]);
            });
            this.gridElement?.appendChild(videoCardElement);
        });
        this.renderChunkIndex = end;
        if (this.renderChunkIndex < this.currentItems.length) {
            setTimeout(() => this.renderNextChunk(targetElement), 0);
        }
    }
    dispose() {
        this.contextMenu.close();
        this.gridElement = null;
        this.currentItems = [];
    }
    createVideoCardElement(videoItem) {
        const cardElement = document.createElement('figure');
        cardElement.className = 'video-card dynamic-video-card';
        const iconContainer = document.createElement('div');
        iconContainer.className = 'video-card-icon-wrapper';
        if (videoItem.isDirectory) {
            iconContainer.innerHTML = `
      <svg width="48" height="48" viewBox="0 0 24 24" fill="none"
      stroke="var(--orange)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
      </svg>
      `;
        }
        else {
            iconContainer.innerHTML = `
      <svg width="48" height="48" viewBox="0 0 24 24" fill="none"
      stroke="#e74c3c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M23 7l-7 5 7 5V7z"></path>
      <rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect>
      </svg>
      `;
        }
        const titleElement = this.createTitleElement(videoItem.name);
        cardElement.append(iconContainer, titleElement);
        return cardElement;
    }
    createTitleElement(title) {
        const captionElement = document.createElement('figcaption');
        captionElement.className = 'video-card-caption';
        captionElement.textContent = title;
        return captionElement;
    }
}
//# sourceMappingURL=VideoContentContainer.js.map