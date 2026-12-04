# Структура проекта

## Текущие файлы

Корень содержит PRD.md, PROJECT.md и AGENTS.md. Профильные документы находятся в docs/, а готовые задания — в prompts/WORK_CHATS.md. Карта документов и их назначение указаны в [PROJECT.md](../PROJECT.md).

## Рабочая структура реализации

Игра использует статический HTML5, CSS и классические сценарии JavaScript. Карта, часы, журнал и диалоги доступны браузеру как обычный HTML. Для локального запуска достаточно открыть исходный `index.html`. Архивы распространяют готовые статические файлы.

~~~text
index.html             # меню, сюжетные страницы, карта, журналы и диалоги
assets/audio/          # фоновые WAV и три готовых микса с речью
src/
  content/
    chapters.js        # семь глав, сцены, реплики и варианты ответа
  game/
    day.js             # задания, зоны, часы, обход, конфликт и сюжетное событие
    story.js           # переходы кампании и правила последней смены
  platform/
    guest-profile.js   # формат гостевого снимка, хранилище и флаги диагностики
    game-platform.js   # локальный режим и адаптер SDK Яндекс Игр
  ui/
    day-view.js        # интерфейс дня P2 и передача его итога кампании
    part-map.js        # управление картой в двух игровых главах
    scene-audio.js     # фрагменты сцен, ручная настройка и пауза воспроизведения
    story-view.js      # навигация, сюжетные экраны и последняя смена
    story.css          # оригинальные иллюстрации и оформление сюжетных страниц
    styles.css         # оформление и временная иллюстрация карты
scripts/
  make-audio.cjs       # воспроизводимое создание четырёх WAV
  make-voices.cjs      # офлайн-синтез и подмешивание трёх реплик
  build.ps1            # упаковка локального и платформенного ZIP
tests/
  browser/p6.cjs       # приёмка распакованных ZIP через Playwright в Chrome и Edge
  audio.test.cjs       # жест, ручное отключение, фокус и события SDK
  day.test.cjs         # проверки переходов игрового дня через node:test
  platform.test.cjs    # гостевые снимки, ошибки хранилища, флаги и подстановка SDK
  story.test.cjs       # проверки переходов кампании и последней смены
dist/                  # локальные артефакты сборки, игнорируются Git
~~~

Логика дня принимает текущее состояние и возвращает состояние после действия. Интерфейс отвечает за ввод и отображение. Для следующих этапов сохраняется граница между правилами и платформой. Обращения к SDK идут через платформенный слой. Данные глав и заданий получают стабильные идентификаторы для сохранений.

## Запуск и проверка

Из корня проекта в PowerShell открой `index.html` в браузере по умолчанию. Можно также открыть файл из меню браузера. Для чистого запуска скопируй `index.html`, `src/` и `assets/` с сохранением путей. Node.js нужен для проверок и повторной генерации WAV.

~~~powershell
Start-Process -FilePath (Resolve-Path .\index.html).Path
node --check src/game/day.js
node --check src/ui/day-view.js
node --test tests/day.test.cjs tests/story.test.cjs tests/platform.test.cjs tests/audio.test.cjs
~~~

«Начать историю» открывает повестку. «Продолжить» появляется при доступном снимке. День P2 доступен в четвёртой главе. Для повторной загрузки используй тот же браузерный профиль и адрес. Поддержка `localStorage` для `file://` зависит от браузера. Прогон P4 подтверждён в Chrome. Для стабильной области хранения можно обслуживать те же файлы статическим HTTP-сервером на фиксированном localhost-адресе. Конфигурация Яндекс Игр описана в [BACKEND.md](BACKEND.md#подключение-яндекс-игр), браузерная проверка — в [QA_RELEASE.md](QA_RELEASE.md#проверка-сохранений-и-адаптера-p4).

## Упаковка P5

Из корня проекта запусти PowerShell 7. Для упаковки готовых WAV нужен только `build.ps1`. Для пересборки звука скачай `espeak-ng.msi` из официального релиза 1.52.0 в `dist/tts/espeak-ng-1.52.0.msi` и распакуй его командой `msiexec /a`. SHA-256 использованного MSI — `7F673C709EA5DD579D3B5EBB98688CC575328A6AB7438D2BC405B88CEDAEAFB9`. [Релиз eSpeak NG](https://github.com/espeak-ng/espeak-ng/releases/tag/1.52.0)

~~~powershell
$ttsDir = (Resolve-Path .\dist\tts).Path
$unpack = '/a "{0}" /qn TARGETDIR="{1}"' -f (Join-Path $ttsDir 'espeak-ng-1.52.0.msi'), (Join-Path $ttsDir 'image')
$process = Start-Process msiexec.exe -ArgumentList $unpack -WindowStyle Hidden -Wait -PassThru
if ($process.ExitCode) { throw "Распаковка MSI завершилась с кодом $($process.ExitCode)" }
$tts = (Get-ChildItem -LiteralPath (Join-Path $ttsDir 'image') -Recurse -Filter espeak-ng.exe | Select-Object -First 1).FullName
node scripts/make-audio.cjs
node scripts/make-voices.cjs $tts
~~~

`make-voices.cjs` копирует портативный движок во временную папку, потому что Windows-версия 1.52.0 завершалась с ошибкой при прямом запуске из пути проекта с кириллицей. Для синтеза нужен путь `TEMP` из ASCII-символов. При обычном запуске игры движок не нужен.

~~~powershell
pwsh -NoProfile -File scripts/build.ps1
tar -tf dist/new-track-local.zip
tar -tf dist/new-track-yandex.zip
~~~

Оба архива содержат `index.html` в корне, сценарии и стили из `src/`, три микса с речью и `train.wav`. Исходные фоны трёх озвученных сцен, движок, тесты, документация и сценарии сборки лежат вне архивов. Платформенный архив включает SDK через `data-platform="yandex"` в упакованном `index.html`. Локальный архив сохраняет `data-platform="local"`. Скрипт выводит размеры ZIP, сумму размеров файлов внутри и четыре крупнейших файла. Результаты замера записаны в [QA_RELEASE.md](QA_RELEASE.md#проверка-звука-и-архивов-p5).

## Приёмка P6

После упаковки запусти браузерную проверку. Она распаковывает оба архива во временную папку, открывает локальную версию по `file://` и проверяет платформенную версию с подстановкой `/sdk.js`.

~~~powershell
node tests/browser/p6.cjs chrome
node tests/browser/p6.cjs msedge
~~~

Проверке нужны Node.js, Playwright, `tar` и установленные браузеры. Для встроенной копии Playwright укажи её каталог в `PLAYWRIGHT_MODULE`. В игровой сборке зависимости нет. [Результаты приёмки](QA_RELEASE.md#техническая-приёмка-p6) · [Пакет плейтеста](PLAYTEST.md)
