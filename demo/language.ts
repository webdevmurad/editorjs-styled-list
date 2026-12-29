export const en = new URLSearchParams(location.search).get('lang') === 'en'

const english: Record<string, string> = {
    'Сбросить пример': 'Reset sample', 'Сбросить': 'Reset', 'Добавить список': 'Add list',
    'Редактор списков': 'List editor', 'Редактор': 'Editor', 'Просмотр': 'Preview',
    'Настройки списка': 'List settings', 'Тип списка': 'List type',
    'Нумерованный': 'Numbered', 'Маркированный': 'Bulleted', 'Цвет списка': 'List color',
    'Чёрный': 'Black', 'Оранжевый': 'Orange', 'Зелёный': 'Green', 'Размер текста': 'Text size',
    'Обычный размер': 'Regular size', 'Крупный размер': 'Large size',
    '— новый пункт. На пустом последнем пункте — выход из списка.': 'adds an item. On an empty last item, it ends the list.',
    'Результат сохранения': 'Saved output', 'Копировать JSON': 'Copy JSON', 'Копировать': 'Copy',
    'Вывод JSON': 'JSON output', 'Блок': 'Block', 'Документ': 'Document', 'Данные Editor.js': 'Editor.js data',
    'Загрузка…': 'Loading…', 'Вернуть исходные списки?': 'Restore the sample lists?',
    'Текущие изменения будут потеряны.': 'Your edits will be lost.', 'Отмена': 'Cancel',
    'Выберите список в редакторе, чтобы увидеть его данные. При перезагрузке правки сбросятся.':
        'Select a list to inspect its data. Reloading the page resets the example.',
}

export function localize() {
    if (!en) return
    document.documentElement.lang = 'en'
    const switcher = document.querySelector<HTMLAnchorElement>('#language')!
    switcher.href = '?lang=ru'
    switcher.lang = 'ru'
    switcher.textContent = 'RU'
    switcher.setAttribute('aria-label', 'Русский')
    document.querySelectorAll('body *').forEach(element => {
        for (const attr of ['title', 'aria-label']) {
            const value = element.getAttribute(attr)
            if (value && english[value]) element.setAttribute(attr, english[value])
        }
        for (const node of element.childNodes) {
            if (node.nodeType !== Node.TEXT_NODE) continue
            const key = node.textContent?.trim()
            if (key && english[key]) node.textContent = node.textContent!.replace(key, english[key])
        }
    })
}
