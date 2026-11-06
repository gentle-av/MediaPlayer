import { ContextMenu } from './ContextMenu.js';
import { BookRefreshModal } from '../modals/BookRefreshModal.js';
export class BookBackgroundMenu {
    constructor(bookStore) {
        this.bookStore = bookStore;
        this.contextMenu = new ContextMenu();
    }
    bind(element, siblingMenu, onRefreshed) {
        element.addEventListener('contextmenu', (e) => {
            if (e.target === element) {
                e.preventDefault();
                e.stopPropagation();
                if (siblingMenu) {
                    siblingMenu.close();
                }
                this.contextMenu.show(e, [
                    {
                        label: 'Обновить библиотеку',
                        action: () => {
                            const refreshModal = new BookRefreshModal(this.bookStore);
                            refreshModal.open(() => {
                                if (onRefreshed) {
                                    void onRefreshed();
                                }
                            });
                        },
                    },
                ]);
            }
        });
    }
    close() {
        this.contextMenu.close();
    }
}
//# sourceMappingURL=BookBackgroundMenu.js.map