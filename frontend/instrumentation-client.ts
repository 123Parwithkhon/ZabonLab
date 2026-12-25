import type { InstallEvent } from "@/lib/install";

// Next.js запускает этот файл раньше React. Браузер может предложить установку в любой момент,
// поэтому запоминаем приглашение здесь, а показывает его components/install-app.tsx.
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  window.installEvent = event as InstallEvent;
  window.dispatchEvent(new Event("installready"));
});
