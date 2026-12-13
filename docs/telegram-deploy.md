# Telegram-бот: независимый запуск

Бот, его API и PostgreSQL работают отдельным Compose-проектом в `/opt/zyrk-telegram` на домашнем сервере. Они подключаются к существующей Ollama и по умолчанию используют `qwen3:4b-instruct`. Мобильное приложение, его API и база не меняются. Истории Telegram-бота хранятся в его отдельной базе и не объединяются с историями мобильного приложения.

Состояние бота, отзывы и база хранятся в отдельных Docker-томах `bot-data` и `db-data`. Не используйте `docker compose down -v`: эта команда удалит оба тома и данные. Для остановки используйте `stop`. Только владелец, чей числовой Telegram ID задан в `.env` как `FEEDBACK_ADMIN_ID`, может просматривать последние отзывы командой `/feedbacks`; пользователи отправляют их через `/feedback`.

Нужны созданный в [@BotFather](https://t.me/BotFather) отдельный бот, Docker Compose и запущенный контейнер `pavel-zyrk-ollama` в сети `pavel-zyrk-model-net`. Токен бота — секрет: его не нужно отправлять в переписку, записывать в Git или показывать в выводе команд. Один токен должен обслуживаться только одним работающим экземпляром бота.

## На домашнем сервере

Структура каталога `/opt/zyrk-telegram`: `telegram/`, `backend/` и `deploy/telegram/`. Откройте WSL-терминал с доступом к Docker, например с Mac:

```sh
ssh -t -F ~/.ssh/config_pavellv_pc -o HostName=pavellv-pc.tailb17244.ts.net -o HostKeyAlias=192.168.0.22 pavellv_pc 'wsl -d Ubuntu -u root -- bash'
```

На сервере перейдите в каталог проекта и убедитесь, что `.env` уже создан при развёртывании и содержит пароль базы. Добавьте токен через скрытое приглашение. Команда не перезаписывает существующий файл и не добавит повторный токен:

```bash
cd /opt/zyrk-telegram/deploy/telegram
umask 077
test -f .env || { echo 'Файл .env с паролем базы отсутствует'; exit 1; }
if grep -q '^BOT_TOKEN=' .env; then
  echo 'BOT_TOKEN уже задан; для его замены отредактируйте .env безопасным способом.'
else
  read -rsp 'Токен Telegram-бота: ' BOT_TOKEN; printf '\n'
  printf 'BOT_TOKEN=%s\n' "$BOT_TOKEN" >> .env
  unset BOT_TOKEN
fi
```

Файл `.env` остаётся на сервере и исключён из Git. Не запускайте `docker compose config` без `--quiet`: команда выводит подставленные секреты. Docker-администраторы сервера также могут прочитать переменные контейнеров.

```sh
docker compose config --quiet
docker compose up -d --build
docker compose run --rm --no-deps bot node set-avatar.js
docker compose ps
docker compose logs --tail=100 bot
```

Сеть `pavel-zyrk-model-net` подключена только к API; бот обращается к API по отдельной внутренней сети проекта и делает исходящие запросы к Telegram. Существующую сеть и контейнер модели Compose не пересоздаёт. При необходимости модель можно задать переменной `AI_MODEL` в `.env` и пересоздать API: `docker compose up -d api`.

Управление из той же папки:

```sh
docker compose stop bot
docker compose start bot
docker compose up -d --build bot  # обновить только бот после изменения его исходников
docker compose up -d --build api  # обновить API отдельно
```

После запуска откройте бота в Telegram, отправьте `/start`, создайте квест и выберите действие. Проверка состояния контейнера сама по себе не подтверждает доступ к Telegram, API или реальную генерацию.
Скрипт `set-avatar.js` один раз загружает изображение на основе логотипа заставки приложения; он не запускается автоматически при каждом рестарте.
