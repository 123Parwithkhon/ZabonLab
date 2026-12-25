// Готовит главную страницу для GitHub Pages: там нет сервера и базы, только готовые файлы.
// Запуск при собранном сайте:  npm run build ; npm run start -- -p 3100 ; node scripts/build-pages.mjs ..
// Результат лежит в корне проекта: index.html, tg/, site/. Оттуда его берёт GitHub Pages (ветка main).
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const site = process.env.SITE ?? "http://localhost:3100";
const out = path.resolve(process.argv[2] ?? "pages");
const github = "https://github.com/123Parwithkhon/ZabonLab";
const home = "https://123parwithkhon.github.io/ZabonLab/";

const texts = {
  ru: {
    try: "Попробовать",
    code: "Код проекта на GitHub",
    end: "Это страница о проекте. Регистрация, уроки и лаборатория заработают онлайн, когда сайт будет размещён на сервере. Сейчас проект можно запустить на своём компьютере.",
    how: "Это описание работы на полной версии платформы. Новый пользователь начинает с роли студента, а роль преподавателя или эксперта назначает администратор.",
  },
  tg: {
    try: "Санҷидан",
    code: "Рамзи лоиҳа дар GitHub",
    end: "Ин саҳифа дар бораи лоиҳа аст. Бақайдгирӣ, дарсҳо ва озмоишгоҳ вақте онлайн кор мекунанд, ки сомона дар сервер ҷойгир шавад. Ҳоло лоиҳаро дар компютери худ ба кор андохтан мумкин аст.",
    how: "Ин тавсифи кор дар нусхаи пурраи платформа аст. Корбари нав бо нақши донишҷӯ оғоз мекунад, нақши омӯзгор ё коршиносро маъмур таъин мекунад.",
  },
};

/** Живой пример без React: то же, что components/landing/demo.tsx. */
function demo() {
  const buttons = [...document.querySelectorAll("#demo button[aria-pressed]")];
  const words = buttons.map((button) => button.textContent);
  const [title, count] = document.querySelectorAll("#demo [aria-live] > p:first-child > span");
  const list = document.querySelector("#demo [aria-live] ul");
  const row = list.firstElementChild.cloneNode(true);
  const on = buttons.find((b) => b.ariaPressed === "true").className;
  const off = buttons.find((b) => b.ariaPressed === "false").className;
  const plural = new Intl.PluralRules("ru");
  const say = (n) =>
    document.documentElement.lang === "tg" ? `${n} маротиба омадааст` : `встретилось ${n} ${plural.select(n) === "few" ? "раза" : "раз"}`;
  const show = (word) => {
    const found = words.flatMap((w, i) => (w.toLowerCase() === word ? [i] : []));
    buttons.forEach((button, i) => {
      button.ariaPressed = String(found.includes(i));
      button.className = found.includes(i) ? on : off;
    });
    title.textContent = word;
    count.textContent = say(found.length);
    list.replaceChildren(
      ...found.map((i) => {
        const item = row.cloneNode(true);
        const [left, middle, right] = item.children;
        left.textContent = words.slice(Math.max(0, i - 3), i).join(" ");
        middle.textContent = words[i];
        right.textContent = words.slice(i + 1, i + 4).join(" ");
        return item;
      }),
    );
  };
  buttons.forEach((button) => button.addEventListener("click", () => show(button.textContent.toLowerCase())));
}

/** Сообщение об установке без React: то же, что components/install-app.tsx. */
function install(t, worker) {
  if (navigator.serviceWorker) navigator.serviceWorker.register(worker).catch(() => {});
  const button = document.getElementById("install-app");
  const box = document.getElementById("install-box");
  const [ask, hint] = [document.getElementById("install-ask"), document.getElementById("install-hint")];
  if (matchMedia("(display-mode: standalone)").matches || navigator.standalone === true) return;
  const KEY = "zabonlab-install-later";
  const phone = matchMedia("(pointer: coarse)").matches;
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  let event;
  const postponed = () => {
    try {
      return Date.now() - Number(localStorage.getItem(KEY) ?? 0) < 14 * 24 * 60 * 60 * 1000;
    } catch {
      return false;
    }
  };
  const open = () => {
    ask.hidden = !event;
    hint.hidden = Boolean(event);
    hint.textContent = apple && phone ? t.apple : phone ? t.menu : t.desktop;
    box.hidden = false;
  };
  const later = () => {
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {
      // Хранилище закрыто: предложим ещё раз в следующий раз.
    }
    box.hidden = true;
  };
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    event = e;
    if (!postponed() || !box.hidden) open();
  });
  addEventListener("appinstalled", () => {
    box.hidden = true;
    button.hidden = true;
  });
  button.addEventListener("click", open);
  box.querySelectorAll("[data-later]").forEach((item) => item.addEventListener("click", later));
  document.getElementById("install-now").addEventListener("click", () => {
    const now = event;
    event = undefined;
    later();
    now?.prompt();
  });
  if (phone && !postponed()) setTimeout(() => box.hidden && open(), 2500);
}

const escape = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

/** Классы те же, что у React-версии, поэтому стили для них уже есть в site.css. */
function installBox(t, buttonClass) {
  return `<style>#install-box[hidden],#install-box [hidden],#install-app[hidden]{display:none}</style>
<section id="install-box" hidden aria-label="${escape(t.title)}" class="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-50 mx-auto grid max-w-md gap-3 rounded-2xl md:right-6 md:left-auto md:w-md border bg-background p-4 shadow-xl motion-safe:animate-in motion-safe:slide-in-from-bottom-6">
<div class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
<span aria-hidden="true" lang="tg" class="grid size-12 place-items-center rounded-xl bg-primary text-2xl font-bold text-white">Ӯ</span>
<div><p class="leading-snug font-semibold">${escape(t.title)}</p><p class="text-base leading-snug text-muted-foreground">${escape(t.text)}</p></div>
<button type="button" data-later aria-label="${escape(t.later)}" class="-mt-2 -mr-2 grid size-11 place-items-center">✕</button></div>
<div id="install-ask" class="grid grid-cols-2 gap-3"><button type="button" id="install-now" class="${buttonClass} bg-primary text-white">${escape(t.install)}</button><button type="button" data-later class="${buttonClass}">${escape(t.later)}</button></div>
<p id="install-hint" hidden class="rounded-lg bg-secondary p-3 text-base leading-snug"></p></section>`;
}

async function get(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response;
}

function replace(html, pattern, value, times) {
  const found = html.match(pattern)?.length ?? 0;
  if (found !== times) throw new Error(`Страница изменилась: ${pattern} найдено ${found}, ожидалось ${times}`);
  return html.replace(pattern, value);
}

async function page(locale, folder) {
  const t = texts[locale];
  const up = folder ? "../" : "./";
  let html = await (await get(`${site}/${locale}`)).text();
  const styles = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/g)].map((m) => m[1]);
  if (styles.length === 0) throw new Error("Стили не найдены");
  const title = html.match(/<title>([^<]+)/)[1];
  const description = html.match(/<meta name="description" content="([^"]+)"/)[1];

  html = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "")
    .replace(/<link\b[^>]*>/g, "")
    .replace(
      "</head>",
      `<link rel="icon" href="${up}site/icon-192.png"/><link rel="apple-touch-icon" href="${up}site/icon-192.png"/><link rel="stylesheet" href="${up}site/site.css"/><link rel="manifest" href="${up}site/manifest.webmanifest"/><meta name="theme-color" content="#ffffff"/>` +
        `<meta property="og:type" content="website"/><meta property="og:title" content="${title}"/><meta property="og:description" content="${description}"/>` +
        `<meta property="og:url" content="${home}${folder}"/><meta property="og:image" content="${home}site/icon-512.png"/><meta name="twitter:card" content="summary"/></head>`,
    );
  html = replace(html, /<section class="bg-primary text-white">(?=<div class="[^"]*py-12)/g, '<section id="demo" class="bg-primary text-white">', 1);
  // Вход и регистрация без сервера не работают: вместо них пример и код проекта.
  html = replace(html, new RegExp(`(<a [^>]*)href="/${locale}/login"([^>]*>)[^<]*`, "g"), `$1href="${github}"$2GitHub`, 1);
  let turn = 0;
  html = replace(html, new RegExp(`(<a [^>]*)href="/${locale}/register"([^>]*>)[^<]*`, "g"), (_, a, b) =>
    turn++ === 0 ? `${a}href="#demo"${b}${t.try}` : `${a}href="${github}"${b}${t.code}`, 2);
  html = replace(html, /(<section id="how"[\s\S]*?<\/h2><p[^>]*>)[^<]*/g, `$1${t.how}`, 1);
  html = replace(html, /(<\/h2><p[^>]*>)[^<]*(<\/p><a [^>]*href="https:\/\/github)/g, `$1${t.end}$2`, 1);
  html = html.replace(/href="\/ru\/?"/g, `href="${up}"`).replace(/href="\/tg\/?"/g, `href="${up}tg/"`);
  const messages = JSON.parse(await readFile(new URL(`../messages/${locale}.json`, import.meta.url), "utf8")).Install;
  html = html.replace(
    "</body>",
    () =>
      `${installBox(messages, html.match(/<button[^>]*id="install-app"[^>]*>/)[0].match(/class="([^"]*)"/)[1])}` +
      `<script>(${demo})();(${install})(${JSON.stringify(messages)},"${up}sw.js")</script></body>`,
  );
  const left = html.match(/(href|src)="\/[^"]*"/g);
  if (left) throw new Error(`Остались ссылки на сервер: ${left}`);
  await mkdir(path.join(out, folder), { recursive: true });
  await writeFile(path.join(out, folder, "index.html"), html);
  return styles;
}

const styles = new Set([...(await page("ru", "")), ...(await page("tg", "tg/"))]);
await mkdir(path.join(out, "site", "fonts"), { recursive: true });
let css = "";
for (const href of styles) {
  const url = new URL(href, site);
  let part = await (await get(url)).text();
  for (const [, file] of part.matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)) {
    const name = path.basename(file);
    await writeFile(path.join(out, "site", "fonts", name), Buffer.from(await (await get(new URL(file, url))).arrayBuffer()));
    part = part.replaceAll(file, `fonts/${name}`);
  }
  css += part;
}
await writeFile(path.join(out, "site", "site.css"), css);
await writeFile(path.join(out, ".nojekyll"), "");
const images = ["icon-192.png", "icon-512.png", "icon-maskable.png", "screen-wide.png", "screen-phone.png"];
for (const image of images) await copyFile(new URL(`../public/${image}`, import.meta.url), path.join(out, "site", image));

// Пути считаются от самого манифеста, он лежит в папке site.
const manifest = {
  id: "/ZabonLab/",
  name: "ЗабонЛаб",
  short_name: "ЗабонЛаб",
  description: "Учебная платформа по цифровой лингвистике таджикского языка",
  lang: "ru",
  start_url: "../",
  scope: "../",
  display: "standalone",
  background_color: "#ffffff",
  theme_color: "#ffffff",
  icons: [
    { src: "icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "icon-512.png", sizes: "512x512", type: "image/png" },
    { src: "icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
  screenshots: [
    { src: "screen-wide.png", sizes: "1280x800", type: "image/png", form_factor: "wide" },
    { src: "screen-phone.png", sizes: "780x1688", type: "image/png", form_factor: "narrow" },
  ],
};
await writeFile(path.join(out, "site", "manifest.webmanifest"), JSON.stringify(manifest, null, 2));

/** Страница работает и без интернета: сначала сеть, а если её нет, сохранённая копия. */
const fonts = [...css.matchAll(/fonts\/[^"')]*-(?:cyrillic|cyrillic-ext|latin)-wght[^"')]*\.woff2/g)].map((m) => `site/${m[0]}`);
const files = ["./", "tg/", "site/site.css", "site/manifest.webmanifest", "site/icon-192.png", ...new Set(fonts)];
const version = createHash("sha256");
for (const file of ["index.html", "tg/index.html", "site/site.css"]) version.update(await readFile(path.join(out, file)));
await writeFile(
  path.join(out, "sw.js"),
  `// Создан скриптом frontend/scripts/build-pages.mjs
const CACHE = "zabonlab-pages-${version.digest("hex").slice(0, 12)}";
const FILES = ${JSON.stringify(files)};
addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => skipWaiting())));
// На этом адресе живут и другие проекты, поэтому удаляем только свои старые копии.
addEventListener("activate", (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("zabonlab-pages-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => clients.claim())));
addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(registration.scope)) return;
  e.respondWith(fetch(e.request).catch(async () => (await (await caches.open(CACHE)).match(e.request, { ignoreSearch: true })) ?? Response.error()));
});
`,
);
console.log(`Готово: ${out}`);
