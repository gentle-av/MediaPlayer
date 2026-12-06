export class UiStateStore {
    constructor() {
        this.state = {
            currentTab: 'video',
            searchQuery: '',
            currentPath: '/mnt/video',
            currentBookPath: '/mnt/books',
        };
        this.listeners = [];
    }
    static getInstance() {
        if (!UiStateStore.instance) {
            UiStateStore.instance = new UiStateStore();
        }
        return UiStateStore.instance;
    }
    getState() {
        return { ...this.state };
    }
    setSearchQuery(query) {
        this.state.searchQuery = query;
        this.notify();
    }
    setTab(tab) {
        const isTabChanged = this.state.currentTab !== tab;
        this.state.currentTab = tab;
        this.state.searchQuery = '';
        this.notify();
        if (isTabChanged) {
            this.resetContentScroll();
        }
    }
    resetContentScroll() {
        requestAnimationFrame(() => {
            const contentArea = document.querySelector('.content-area');
            if (contentArea) {
                contentArea.scrollTop = 0;
            }
        });
    }
    setCurrentPath(path) {
        this.state.currentPath = path;
        this.notify();
    }
    setBookPath(path) {
        this.state.currentBookPath = path;
        this.notify();
    }
    subscribe(listener) {
        this.listeners.push(listener);
        return () => {
            this.listeners = this.listeners.filter((l) => l !== listener);
        };
    }
    notify() {
        this.listeners.forEach((listener) => listener({ ...this.state }));
    }
}
UiStateStore.instance = null;
//# sourceMappingURL=UiStateStore.js.map