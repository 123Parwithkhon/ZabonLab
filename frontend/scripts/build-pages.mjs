// Готовит главную страницу для GitHub Pages: там нет сервера и базы, только готовые файлы.
// Запуск при собранном сайте:  npm run build ; npm run start -- -p 3100 ; node scripts/build-pages.mjs ..
// Результат лежит в корне проекта: index.html, tg/, site/. Оттуда его берёт GitHub Pages (ветка main).
import { copyFile, mkdir, writeFile } from "node:fs/promises";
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
      `<link rel="icon" href="${up}site/icon-192.png"/><link rel="apple-touch-icon" href="${up}site/icon-192.png"/><link rel="stylesheet" href="${up}site/site.css"/>` +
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
  html = html.replace("</body>", `<script>(${demo})()</script></body>`);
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
for (const icon of ["icon-192.png", "icon-512.png"]) await copyFile(new URL(`../public/${icon}`, import.meta.url), path.join(out, "site", icon));
console.log(`Готово: ${out}`);
