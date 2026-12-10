import { PlaylistModal } from './modals/PlaylistModal.js';
import { PlaylistStore } from '../core/store/PlaylistStore.js';
import { PlaybackManager } from '../core/player/PlaybackManager.js';
import { UiStateStore } from '../core/store/UiStateStore.js';
import { PlaylistClearConfirmModal } from './modals/PlaylistClearConfirmModal.js';
import { MusicStore } from '../core/store/MusicStore.js';
import { ToastService } from './components/ToastService.js';
import { MelodyQuizModal } from './modals/MelodyQuizModal.js';

export class Header {
  constructor(

  private musicStore: MusicStore,

  private playlistStore: PlaylistStore,

  private playbackManager: PlaybackManager,
  ) {}

  public render(): HTMLElement {
    const header = document.createElement('header');
    header.className = 'app-header';
    const brandSection = this.createBrand();
    const controlsSection = document.createElement('div');
    controlsSection.className = 'header-controls-section';
    controlsSection.appendChild(this.createSearch());
    header.append(brandSection, controlsSection);
    return header;
  }

  private createBrand(): HTMLElement {
    const brandContainer = document.createElement('div');
    brandContainer.className = 'header-brand';
    const iconWrapper = document.createElement('span');
    iconWrapper.className = 'header-brand-icon';
    iconWrapper.title = 'Угадай мелодию';
    iconWrapper.innerHTML = `
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="2" stroke-linecap="round"
    stroke-linejoin="round">
    <polygon points="5 3 19 12 5 21 5 3"></polygon>
    </svg>
    `;
    iconWrapper.addEventListener('click', () => {
      const quizModal = new MelodyQuizModal(
      this.musicStore,
      this.playbackManager,
      );
      quizModal.open();
    });
    const titleElement = document.createElement('span');
    titleElement.className = 'header-brand-title';
    titleElement.textContent = 'Mediateka';
    brandContainer.append(iconWrapper, titleElement);
    return brandContainer;
  }

  public togglePlaylistButtonVisibility(isVisible: boolean): void {
    const playlistBtn = document.getElementById('headerPlaylistBtn');
    if (playlistBtn) {
      playlistBtn.style.display = isVisible ? 'flex' : 'none';
    }
  }

  public bindSearch(
  onSearch: (searchTerm: string) => void,
  containerElement: HTMLElement,
  ): void {
    const searchInput = containerElement.querySelector(
    '#globalSearchInput',
    ) as HTMLInputElement;
    const clearButton = containerElement.querySelector(
    '.search-clear-btn',
    ) as HTMLElement;
    if (!searchInput || !clearButton) {
      return;
    }
    const currentQuery = UiStateStore.getInstance().getState().searchQuery;
    if (currentQuery) {
      searchInput.value = currentQuery;
      clearButton.classList.add('visible');
    }
    searchInput.addEventListener('input', (event) => {
      const currentTerm = (event.target as HTMLInputElement).value;
      if (currentTerm.length > 0) {
        clearButton.classList.add('visible');
      } else {
        clearButton.classList.remove('visible');
      }
      onSearch(currentTerm);
    });
    clearButton.addEventListener('click', () => {
      searchInput.value = '';
      clearButton.classList.remove('visible');
      onSearch('');
      searchInput.focus();
    });
  }

  private createSearch(): HTMLElement {
    const searchWrapper = document.createElement('div');
    searchWrapper.className = 'search-wrapper';
    const searchBox = document.createElement('div');
    searchBox.id = 'globalSearchBox';
    const vectorRoot = document.createElementNS(
    'http://w3.org',
    'svg',
    );
    vectorRoot.setAttribute('class', 'search-icon');
    vectorRoot.setAttribute('width', '16');
    vectorRoot.setAttribute('height', '16');
    vectorRoot.setAttribute('viewBox', '0 0 24 24');
    vectorRoot.setAttribute('fill', 'none');
    vectorRoot.setAttribute('stroke', 'currentColor');
    vectorRoot.setAttribute('stroke-width', '2');
    vectorRoot.setAttribute('stroke-linecap', 'round');
    vectorRoot.setAttribute('stroke-linejoin', 'round');
    const circleElement = document.createElementNS(
    'http://w3.org',
    'circle',
    );
    circleElement.setAttribute('cx', '11');
    circleElement.setAttribute('cy', '11');
    circleElement.setAttribute('r', '8');
    const lineElement = document.createElementNS(
    'http://w3.org',
    'line',
    );
    lineElement.setAttribute('x1', '21');
    lineElement.setAttribute('y1', '21');
    lineElement.setAttribute('x2', '16.65');
    lineElement.setAttribute('y2', '16.65');
    vectorRoot.append(circleElement, lineElement);
    searchBox.appendChild(vectorRoot);
    const searchInput = document.createElement('input');
    searchInput.id = 'globalSearchInput';
    searchInput.type = 'text';
    searchInput.placeholder = 'Поиск...';
    searchBox.appendChild(searchInput);
    const clearButton = document.createElement('button');
    clearButton.className = 'search-clear-btn';
    const closeVector = document.createElementNS(
    'http://w3.org',
    'svg',
    );
    closeVector.setAttribute('width', '14');
    closeVector.setAttribute('height', '14');
    closeVector.setAttribute('viewBox', '0 0 24 24');
    closeVector.setAttribute('fill', 'none');
    closeVector.setAttribute('stroke', 'currentColor');
    closeVector.setAttribute('stroke-width', '2');
    closeVector.setAttribute('stroke-linecap', 'round');
    closeVector.setAttribute('stroke-linejoin', 'round');
    const firstLine = document.createElementNS(
    'http://w3.org',
    'line',
    );
    firstLine.setAttribute('x1', '18');
    firstLine.setAttribute('y1', '6');
    firstLine.setAttribute('x2', '6');
    firstLine.setAttribute('y2', '18');
    const secondLine = document.createElementNS(
    'http://w3.org',
    'line',
    );
    secondLine.setAttribute('x1', '6');
    secondLine.setAttribute('y1', '6');
    secondLine.setAttribute('x2', '18');
    secondLine.setAttribute('y2', '18');
    closeVector.append(firstLine, secondLine);
    clearButton.appendChild(closeVector);
    searchBox.appendChild(clearButton);
    searchWrapper.appendChild(searchBox);
    return searchWrapper;
  }

  private createPlaylistButton(): HTMLElement {
    const playlistBtn = document.createElement('button');
    playlistBtn.id = 'headerPlaylistBtn';
    playlistBtn.className = 'header-btn';
    const playlistIcon = document.createElement('i');
    playlistIcon.className = 'fas fa-list';
    playlistBtn.appendChild(playlistIcon);
    playlistBtn.appendChild(document.createTextNode(' Плейлист'));
    const badge = document.createElement('span');
    badge.className = 'playlist-badge';
    badge.textContent = '0';
    playlistBtn.appendChild(badge);
    playlistBtn.addEventListener('click', () => {
      const activeName = this.playlistStore.getActivePlaylistName();
      if (!activeName) {
        ToastService.getInstance().show('Нет активного плейлиста', 'info');
        return;
      }
      if (!this.playlistStore.getPlaylist(activeName)) {
        try {
          this.playlistStore.createPlaylist(activeName);
        } catch (e) {
          console.warn(e);
        }
      }
      const currentTracks = this.playlistStore.getPlaylistTracks(activeName);
      const confirmModal = new PlaylistClearConfirmModal();
      const modal = new PlaylistModal(
      currentTracks,
      this.playbackManager,
      this.playlistStore,
      this.musicStore,
      confirmModal,
      );
      modal.open();
    });
    return playlistBtn;
  }
}
