# ЗабонЛаб

Учебная платформа по цифровой лингвистике таджикского языка.

- `database/` — SQL-файлы для SQLyog, единственный источник схемы
- `backend/` — сервер FastAPI, порт 8010
- `frontend/` — сайт Next.js, порт 3000

## Установка (PowerShell, из папки проекта)

Нужны Python 3.12, Node.js и MySQL 8.0.16 или новее с базой из `database/zabonlab.sql`.
После неё выполните в SQLyog `database/02_first_lessons.sql`: он добавит три первых урока на двух языках.

```powershell
cd backend
& "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe" -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
cd ..\frontend
npm.cmd install
```

Напечатанную строку впишите в `backend/.env` как `SECRET_KEY`, туда же `DB_USER` и `DB_PASSWORD`.

## Запуск

Сервер, в первом окне из папки `backend`:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8010
```

Сайт, во втором окне из папки `frontend`:

```powershell
npm.cmd run dev
```

Сайт: http://localhost:3000, описание сервера: http://127.0.0.1:8010/docs

## С телефона

Телефон и компьютер должны быть в одной сети Wi-Fi. Узнайте адрес компьютера командой `ipconfig` (строка IPv4)
и откройте на телефоне `http://этот_адрес:3000`. Если Windows спросит про доступ к сети для Node.js, разрешите частную сеть.
Если адрес компьютера изменился, перезапустите `npm.cmd run dev`.

Кнопка «Установить» и страница «Нет интернета» работают только по HTTPS, то есть на опубликованном сайте.
По домашней сети вместо кнопки показывается подсказка, куда нажать в меню браузера.

## Страница на GitHub Pages

https://123parwithkhon.github.io/ZabonLab/ показывает только главную страницу: сервера и базы на GitHub Pages нет.
Её файлы лежат в корне проекта (`index.html`, `tg/`, `site/`), их готовит `frontend/scripts/build-pages.mjs` (как запускать, написано в начале файла).

## Проверки

```powershell
# в backend, MySQL должна работать; тесты ничего не оставляют в базе
.\.venv\Scripts\python.exe -m pytest
# в frontend
npm.cmd run lint
npm.cmd run build
```

## Первый администратор

Зарегистрируйтесь на сайте, затем выполните в SQLyog:

```sql
UPDATE zabonlab.users SET role = 'admin' WHERE email = 'ваша_почта';
```

Остальные роли (студент, преподаватель, эксперт, администратор) он назначает на сайте: кабинет → «Пользователи и роли».
Сам администратор может работать в любой роли: в кабинете он выбирает «Студент», «Преподаватель», «Эксперт» или «Администратор».
В разделе «Пользователи и роли» можно и закрыть человеку вход. Свою роль администратор изменить не может.

## Забытый пароль

Без почты: администратор открывает «Пользователи и роли», нажимает «Ссылка для нового пароля» и передаёт её человеку.
Ссылка действует один час и срабатывает один раз. Если войти не может сам администратор, из папки `backend`:

```powershell
.\.venv\Scripts\python.exe -m app.reset_link ваша_почта
```

Чтобы сайт сам присылал такие письма, заполните в `backend/.env` строки `SITE_URL` и `SMTP_…`
(образец в `.env.example`) и перезапустите сервер.

## Файлы

Записи речи лежат в `backend/storage`, в базе хранится только путь. Копируйте эту папку вместе с базой.
