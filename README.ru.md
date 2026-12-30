# Styled List для Editor.js

[English](README.md) · **Русский**

[![npm](https://img.shields.io/npm/v/editorjs-styled-list)](https://www.npmjs.com/package/editorjs-styled-list)
[![Tests](https://github.com/webdevmurad/editorjs-styled-list/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/webdevmurad/editorjs-styled-list/actions/workflows/test.yml)
[![MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/webdevmurad/editorjs-styled-list/blob/main/LICENSE)

Меняйте цвет и размер всего списка вместе с маркерами и номерами. Новые пункты наследуют оформление. Плагин поддерживает одноуровневые списки, форматирование фрагментов текста и режим чтения.

**[Открыть демо](https://webdevmurad.github.io/editorjs-styled-list/?lang=ru)** · [Установка](#установка) · [Формат данных](#формат-данных)

![Три варианта списков и JSON выбранного блока](assets/demo-ru.png)

## Установка

Используйте сборщик с поддержкой ES-модулей и CSS. Подключите Editor.js как зависимость приложения, а стили плагина импортируйте один раз.

```sh
npm install @editorjs/editorjs@2.31.7 editorjs-styled-list@1.0.1
```

```html
<div id="editorjs"></div>
```

```js
import EditorJS from '@editorjs/editorjs'
import { ListPlugin } from 'editorjs-styled-list'
import 'editorjs-styled-list/style.css'

const editor = new EditorJS({
  holder: 'editorjs',
  tools: {
    list: {
      class: ListPlugin,
      inlineToolbar: ['bold', 'italic', 'link'],
      config: { language: 'ru', placeholder: 'Пункт списка' },
    },
  },
  data: {
    blocks: [{
      type: 'list',
      data: {
        style: 'ordered',
        color: 'green',
        size: 'big',
        items: ['Составить маршрут', 'Купить билет на паром'],
      },
    }],
  },
})
```

Для установки из архива скачайте файл `.tgz` из [релизов GitHub](https://github.com/webdevmurad/editorjs-styled-list/releases) и укажите в команде установки путь к нему вместо имени пакета.

## Редактирование

Добавьте блок **Styled List** через «+». Откройте меню с шестью точками, чтобы изменить тип списка, цвет и размер. Верхняя панель и просмотр JSON входят только в демоприложение.

- Enter разделяет пункт по курсору. На пустом последнем пункте Enter переводит курсор в новый абзац.
- Shift+Enter переносит строку внутри пункта. Если разделить жирный текст посередине, набор продолжится жирным шрифтом.
- При вставке нескольких строк или HTML-списка каждая строка или пункт становится отдельным пунктом. Вложенные списки из буфера преобразуются в одноуровневые.
- Ctrl+Z (⌘Z) отменяет правки в текущем списке. Ctrl+Y или Ctrl+Shift+Z (⇧⌘Z) повторяет отменённое действие. Каждый список хранит до 50 изменений. Замена блока или перезагрузка документа сбрасывает историю.
- Backspace в начале пункта объединяет его с предыдущим. Delete в конце пункта присоединяет следующий.
- `config.language` задаёт язык настроек (`ru` или `en`). По умолчанию используется язык страницы, для остальных языков — английский. `config.placeholder` задаёт подсказку пустого пункта.

### Цвета и ссылки

Задайте контейнеру редактора `color-scheme: dark` для тёмного фона или `color-scheme: light dark`, если фон следует системной теме. Браузеры с поддержкой `light-dark()` меняют оттенки текста и маркеров без изменения JSON. Относительные ссылки вроде `../guide`, `docs/start`, `?lang=ru` и `#intro` сохраняются в исходном виде.

## Формат данных

Пример результата `await editor.save()` для одного блока без служебного идентификатора Editor.js.

```json
{
  "type": "list",
  "data": {
    "style": "ordered",
    "color": "green",
    "size": "big",
    "classColor": "cdxColorGreen",
    "classSize": "cdxFontSizeBig",
    "items": ["Составить маршрут", "Купить билет на паром"]
  }
}
```

| Поле | Значения | По умолчанию |
| --- | --- | --- |
| style | ordered, unordered | unordered |
| color | black, orange, green | black |
| size | default (1rem), big (1.25rem) | default |
| items | Массив строк с разметкой | Один пустой пункт |

Классы `classColor` и `classSize` вычисляются из настроек. При открытии старых данных без явных настроек плагин читает эти классы. Доступны типы `ListInput`, `ListData` и `ListPluginConfig`.

### Перенос документов

Сохраните ключ `list`, если он уже используется в документах. Плагин читает плоские пункты Editor.js List 2.x с полем `content` и сохраняет их как строки. Метаданные, особые схемы нумерации и начальный номер при этом теряются. Перед переносом сделайте копию и вызовите `readListItems(block.data)` для каждого списка. Вложенность и чек-листы не поддерживаются, при их обнаружении функция выдаёт TypeError.

## Разработка

Для разработки подойдёт Node.js 22.12+ в линейке 22.x или Node.js 24. Выполните `npm ci` и `npm run dev`. [Локальное демо](http://127.0.0.1:5174/?lang=ru) сбрасывается при перезагрузке. В PowerShell вместо `npm` можно использовать `npm.cmd`.

- `list-plugin.ts` и `list-plugin.css` содержат код и стили плагина. Примеры находятся в `demo/sample.ts`.
- `npm test` запускает тесты в установленном Chrome. Для других браузеров выполните `npx playwright-core install chromium firefox webkit` и задайте имя браузера через переменную окружения `BROWSER`.
- `npm run build` проверяет типы и собирает библиотеку в `dist/`, демо в `dist-demo/`.
- `npm run check:size` сравнивает две сборки Vite с Editor.js. Каждая часть JavaScript и CSS сжимается отдельно с уровнем gzip 9. Если плагин добавляет больше 5 120 байт (5 КиБ), проверка завершается ошибкой. GitHub Actions запускает её при отправке изменений, создании или обновлении pull request и сборке релиза.
- `npm run pack:release` создаёт архив npm в `artifacts/`, устанавливает его во временный проект и проверяет JavaScript, CSS и типы.

## Выпуск стабильной версии

1. Подготовьте версию, lock-файл, обе инструкции README и журнал изменений через PR в `dev`. Объедините релизный PR с `main` и дождитесь успешного запуска **Tests** для этого коммита.
2. Перед первым автоматическим выпуском настройте [Trusted Publishing в npm](https://docs.npmjs.com/trusted-publishers/). Выберите GitHub Actions, владельца `webdevmurad`, репозиторий `editorjs-styled-list`, файл `release.yml` и окружение `npm`. Разрешите прямую публикацию через `npm publish`. Создайте привязку не раньше чем за двое суток до первой публикации. Окружение GitHub принимает только теги `v*`. Используйте сервер GitHub с Node.js 24 и npm 11.5.1 или новее. Токен npm не нужен.
3. После согласования выпуска с владельцем поставьте тег `vX.Y.Z` на последний коммит **main** и опубликуйте стабильный GitHub Release для этого тега с описанием из журнала изменений. Проверьте коммит, поскольку по умолчанию выбрана ветка `dev`. Одна отправка тега публикацию не запускает.
4. Следите за запуском **Release package** в Actions. Он проверяет тег, результаты CI для `main` и данные пакета, прикрепляет проверенный архив и сверяет SHA-512 после скачивания. Только задание публикации запрашивает OIDC-токен. Перед повторным запуском выясните причину ошибки. Если эта версия с тем же архивом уже есть в npm, публикация пропускается. При расхождении архивов задание останавливается.

Для проверки без публикации выполните `node --test tests/npm-release.test.mjs`. Кнопка **Run workflow** в обновлённом процессе запускает сборку и тесты указанного тега без загрузки архива и публикации. После выпуска проверьте точную версию и происхождение пакета в npm, затем синхронизируйте `dev` с `main` через PR.

[MIT](LICENSE) © webdevmurad
