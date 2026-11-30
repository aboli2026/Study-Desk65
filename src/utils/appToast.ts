export const APP_TOAST_EVENT = 'study_app_toast';

export type AppToastVariant = 'info' | 'success' | 'error';

export interface AppToastDetail {
  message: string;
  variant?: AppToastVariant;
}

export function showAppToast(message: string, variant: AppToastVariant = 'info'): void {
  if (typeof window === 'undefined' || !message) return;
  window.dispatchEvent(
    new CustomEvent<AppToastDetail>(APP_TOAST_EVENT, {
      detail: { message, variant },
    })
  );
}
