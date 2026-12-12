export class ToastService {
    constructor() {
        this.containerElement = null;
        this.createContainer();
    }
    static getInstance() {
        if (!ToastService.instance) {
            ToastService.instance = new ToastService();
        }
        return ToastService.instance;
    }
    show(message, type = 'info') {
        if (!this.containerElement || !this.containerElement.isConnected) {
            this.createContainer();
        }
        const toast = document.createElement('div');
        toast.className = `notification ${type}`;
        const label = document.createElement('span');
        label.textContent = message;
        toast.insertAdjacentHTML('afterbegin', this.getIconSvg(type));
        toast.appendChild(label);
        this.containerElement?.appendChild(toast);
        window.setTimeout(() => {
            toast.classList.add('closing');
            const removeToast = () => {
                if (toast.parentNode) {
                    toast.parentNode.removeChild(toast);
                }
            };
            toast.addEventListener('animationend', removeToast, { once: true });
            window.setTimeout(removeToast, 350);
        }, 3000);
    }
    createContainer() {
        this.containerElement = document.createElement('div');
        this.containerElement.className = 'toast-container';
        document.body.appendChild(this.containerElement);
    }
    getIconSvg(type) {
        if (type === 'success') {
            return `<svg class="toast-icon" width="16" height="16" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="2.5" stroke-linecap="round"
      stroke-linejoin="round">
      <polyline points="20 6 9 17 4 12"></polyline>
      </svg>`;
        }
        if (type === 'error') {
            return `<svg class="toast-icon" width="16" height="16" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="2.5" stroke-linecap="round"
      stroke-linejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
      <line x1="15" y1="9" x2="9" y2="15"></line>
      <line x1="9" y1="9" x2="15" y2="15"></line>
      </svg>`;
        }
        return `<svg class="toast-icon" width="16" height="16" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="2.5" stroke-linecap="round"
    stroke-linejoin="round">
    <circle cx="12" cy="12" r="10"></circle>
    <line x1="12" y1="16" x2="12" y2="12"></line>
    <line x1="12" y1="8" x2="12.01" y2="8"></line>
    </svg>`;
    }
}
ToastService.instance = null;
//# sourceMappingURL=ToastService.js.map