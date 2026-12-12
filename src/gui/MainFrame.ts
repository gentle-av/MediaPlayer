import { Header } from './Header.js';
import { Sidebar } from './Sidebar.js';
import { Player } from './Player.js';
import { Settings } from './Settings.js';
import { MusicStore } from '../core/store/MusicStore.js';
import { VideoStore } from '../core/store/VideoStore.js';
import { BookStore } from '../core/store/BookStore.js';
import { PlaylistStore } from '../core/store/PlaylistStore.js';
import { PlaybackManager } from '../core/player/PlaybackManager.js';
import { VideoContentContainer } from './containers/VideoContentContainer.js';
import { MusicContentContainer } from './containers/MusicContentContainer.js';
import { BooksContentContainer } from './containers/BooksContentContainer.js';
import { ComponentFactory, TabType } from './components/ComponentFactory.js';
import { Component } from './components/Component.js';
import { UiStateStore, UiState } from '../core/store/UiStateStore.js';
import { TvPlaybackManager } from './managers/TvPlaybackManager.js';
import { AudioOutputManager } from './managers/AudioOutputManager.js';
import { PlaylistClearConfirmModal } from './modals/PlaylistClearConfirmModal.js';
import { AlbumDeleteConfirmModal } from './modals/AlbumDeleteConfirmModal.js';
import { PlaylistModal } from './modals/PlaylistModal.js';
import { ToastService } from './components/ToastService.js';

export class MainFrame {
  private header: Header;
  private sidebar: Sidebar;
  private settings: Settings;
  private componentFactory: ComponentFactory;
  private currentTab: TabType = 'video';
  private contentArea: HTMLElement | null = null;
  private currentLiveComponent: Component | null = null;
  private isUpdatingContent = false;
  private static readonly TAB_ORDER: Record<TabType, number> = {
    video: 0,
    audio: 1,
    books: 2,
    settings: 3,
  };

  constructor(
  private musicStore: MusicStore,
  private videoStore: VideoStore,
  private bookStore: BookStore,
  private playlistStore: PlaylistStore,
  private playbackManager: PlaybackManager,
  private player: Player,
  private tvPlaybackManager: TvPlaybackManager,
  private audioOutputManager: AudioOutputManager,
  private readonly clearModal: PlaylistClearConfirmModal,
  private readonly deleteAlbumModal: AlbumDeleteConfirmModal,
  ) {
    this.settings = new Settings(
    this.tvPlaybackManager,
    this.audioOutputManager,
    );
    this.componentFactory = new ComponentFactory();
    this.initFactory();
    this.header = new Header(
    this.musicStore,
    this.playlistStore,
    this.playbackManager,
    );
    this.sidebar = new Sidebar((selectedTab: TabType) => {
      void this.switchTab(selectedTab);
    });
  }

  public async initialize(): Promise<void> {
    try {
      await this.musicStore.loadTracksFromServer();
    } catch (error) {
      console.error(error);
    }
  }

  public render(): HTMLElement {
    const appContainer = document.createElement('div');
    appContainer.className = 'app-container';
    appContainer.appendChild(this.header.render());
    const bodyWrapper = document.createElement('div');
    bodyWrapper.className = 'body-wrapper';
    const mainContent = document.createElement('div');
    mainContent.className = 'main-content';
    const sidebarElement = this.sidebar.render();
    mainContent.appendChild(sidebarElement);
    this.contentArea = document.createElement('div');
    this.contentArea.className = 'content-area';
    this.contentArea.tabIndex = -1;
    mainContent.appendChild(this.contentArea);
    bodyWrapper.appendChild(mainContent);
    const renderedPlayer = this.player.render();
    bodyWrapper.appendChild(renderedPlayer);
    appContainer.appendChild(bodyWrapper);
    UiStateStore.getInstance().subscribe(async (state: UiState) => {
      if (this.isUpdatingContent) return;
      const isTabChanged = this.currentTab !== state.currentTab;
      const isPathChanged =
      state.currentTab === 'video' &&
      this.videoStore.getCurrentPath() !== state.currentPath;
      const isBookPathChanged =
      state.currentTab === 'books' &&
      this.bookStore.getCurrentPath() !== state.currentBookPath;
      const currentRenderedQuery = this.contentArea?.dataset?.lastQuery || '';
      if (isTabChanged || isPathChanged || isBookPathChanged) {
        const previousTab = this.currentTab;
        this.currentTab = state.currentTab;
        if (isTabChanged) {
          this.sidebar.setActiveTab(state.currentTab);
        }
        await this.updateContent(
        state.currentTab,
        isTabChanged ? previousTab : undefined,
        );
      } else if (currentRenderedQuery !== state.searchQuery) {
        await this.updateContent(this.currentTab);
      }
      const searchWrapper = appContainer.querySelector(
      '.search-wrapper',
      ) as HTMLElement;
      if (searchWrapper) {
        if (state.currentTab === 'settings') {
          searchWrapper.style.display = 'none';
        } else {
          searchWrapper.style.display = 'inline-flex';
        }
      }
    });
    void this.updateContent(this.currentTab);
    this.bindPlayerControls();
    setTimeout(() => {
      this.header.togglePlaylistButtonVisibility(this.currentTab === 'audio');
      const searchWrapper = appContainer.querySelector(
      '.search-wrapper',
      ) as HTMLElement;
      if (searchWrapper && this.currentTab === 'settings') {
        searchWrapper.style.display = 'none';
      }
    }, 0);
    this.bindHeaderEvents(appContainer);
    return appContainer;
  }

  private initFactory(): void {
    this.componentFactory.register(
    'video',
    () => new VideoContentContainer(this.videoStore, this.playbackManager),
    );
    this.componentFactory.register(
    'audio',
    () =>
    new MusicContentContainer(
    this.musicStore,
    this.playlistStore,
    this.playbackManager,
    this.deleteAlbumModal,
    ),
    );
    this.componentFactory.register(
    'books',
    () => new BooksContentContainer(this.bookStore),
    );
    this.componentFactory.register('settings', () => this.settings);
  }

  private async switchTab(targetTab: TabType): Promise<void> {
    console.log('🔀 [MainFrame] switchTab:', targetTab);
    if (this.currentTab === targetTab) return;
    const previousTab = this.currentTab;
    const searchInput = document.getElementById(
    'globalSearchInput',
    ) as HTMLInputElement;
    if (searchInput) {
      searchInput.value = '';
    }
    const headerElement = document.querySelector('.app-header');
    if (headerElement) {
      const clearBtn = headerElement.querySelector(
      '.search-clear-btn',
      ) as HTMLElement;
      if (clearBtn) {
        clearBtn.classList.remove('visible');
      }
      const searchWrapper = headerElement.querySelector(
      '.search-wrapper',
      ) as HTMLElement;
      if (searchWrapper) {
        if (targetTab === 'settings') {
          searchWrapper.style.display = 'none';
        } else {
          searchWrapper.style.display = 'inline-flex';
        }
      }
    }
    this.currentTab = targetTab;
    this.sidebar.setActiveTab(targetTab);
    await this.updateContent(targetTab, previousTab);
    UiStateStore.getInstance().setTab(targetTab);
  }

  private playTabTransition(
  fromTab?: TabType,
  toTab?: TabType,
  ): void {
    if (!this.contentArea || !fromTab || !toTab || fromTab === toTab) return;
    const fromIndex = MainFrame.TAB_ORDER[fromTab] ?? 0;
    const toIndex = MainFrame.TAB_ORDER[toTab] ?? 0;
    const isForward = toIndex > fromIndex;
    this.contentArea.classList.remove(
    'tab-enter-forward',
    'tab-enter-backward',
    );
    void this.contentArea.offsetWidth;
    this.contentArea.classList.add(
    isForward ? 'tab-enter-forward' : 'tab-enter-backward',
    );
  }

  private async updateContent(
  activeTab: TabType,
  previousTab?: TabType,
  ): Promise<void> {
    console.log('📦 [MainFrame] updateContent:', activeTab);
    if (!this.contentArea) return;
    if (this.isUpdatingContent) return;
    const activeElementBeforeUpdate = document.activeElement as HTMLElement | null;
    const shouldRestoreFocusToContent =
    activeElementBeforeUpdate !== null &&
    (activeElementBeforeUpdate === this.contentArea ||
    this.contentArea.contains(activeElementBeforeUpdate));
    this.isUpdatingContent = true;
    try {
      if (this.currentLiveComponent) {
        this.currentLiveComponent.dispose();
        this.currentLiveComponent = null;
      }
      while (this.contentArea.firstChild) {
        this.contentArea.removeChild(this.contentArea.firstChild);
      }
      const currentQuery = UiStateStore.getInstance().getState().searchQuery;
      this.contentArea.dataset.lastQuery = currentQuery;
      const component = this.componentFactory.create(activeTab);
      this.currentLiveComponent = component;
      try {
        await component.render(this.contentArea);
        if (component.onActivate) {
          await component.onActivate();
        }
        this.playTabTransition(previousTab, activeTab);
      } catch (error) {
        console.error(
        `❌ [MainFrame] Ошибка рендеринга вкладки "${activeTab}":`,
        error,
        );
        while (this.contentArea.firstChild) {
          this.contentArea.removeChild(this.contentArea.firstChild);
        }
        const errorDiv = document.createElement('div');
        errorDiv.className = 'empty';
        errorDiv.textContent = `Ошибка загрузки вкладки "${activeTab}"`;
        this.contentArea.appendChild(errorDiv);
      }
      if (shouldRestoreFocusToContent) {
        this.contentArea.focus({ preventScroll: true });
      }
    } finally {
      this.isUpdatingContent = false;
    }
  }

  private bindPlayerControls(): void {
    this.player.bindControls(
    () => {
      this.playbackManager.togglePlay();
    },
    () => {
      this.playbackManager.stop();
    },
    () => {
      this.playbackManager.playNextTrack();
    },
    () => {
      this.playbackManager.playPreviousTrack();
    },
    (seconds: number) => {
      this.playbackManager.seek(seconds);
    },
    () => {
      this.playbackManager.toggleFullscreen();
    },
    () => {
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
      const modal = new PlaylistModal(
      currentTracks,
      this.playbackManager,
      this.playlistStore,
      this.musicStore,
      this.clearModal,
      );
      modal.open();
    },
    );
  }

  private bindHeaderEvents(containerElement: HTMLElement): void {
    this.header.bindSearch(async (searchTerm: string) => {
      UiStateStore.getInstance().setSearchQuery(searchTerm);
    }, containerElement);
  }
}
