export interface InstallEvent extends Event {
  prompt: () => Promise<unknown>;
}

declare global {
  interface Window {
    /** Приглашение браузера установить сайт, его ловит instrumentation-client.ts. */
    installEvent?: InstallEvent;
  }
}
