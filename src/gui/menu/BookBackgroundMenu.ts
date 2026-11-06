import { BookStore } from '../../core/store/BookStore.js';
import { ContextMenu } from './ContextMenu.js';
import { BookRefreshModal } from '../modals/BookRefreshModal.js';

export class BookBackgroundMenu {

  private readonly contextMenu: ContextMenu;

  constructor(private readonly bookStore: BookStore) {
    this.contextMenu = new ContextMenu();
  }

  public bind(
  element: HTMLElement,
  siblingMenu?: ContextMenu,
  onRefreshed?: () => void | Promise<void>,
  ): void {
    element.addEventListener('contextmenu', (e) => {
      if ((e.target as HTMLElement).closest('.books-card')) {
        return;
      }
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
    });
  }

  public close(): void {
    this.contextMenu.close();
  }
}
