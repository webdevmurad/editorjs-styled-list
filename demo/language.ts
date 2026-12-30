export let en = new URLSearchParams(location.search).get('lang') === 'en'

const english: Record<string, string> = {
    'Сбросить пример': 'Reset sample', 'Сбросить': 'Reset', 'Добавить список': 'Add list',
    'Редактор списков': 'List editor', 'Редактор': 'Editor', 'Просмотр': 'Preview',
    'Настройки списка': 'List settings', 'Тип списка': 'List type',
    'Нумерованный': 'Numbered', 'Маркированный': 'Bulleted', 'Цвет списка': 'List color',
    'Чёрный': 'Black', 'Оранжевый': 'Orange', 'Зелёный': 'Green', 'Размер текста': 'Text size',
    'Обычный размер': 'Regular size', 'Крупный размер': 'Large size',
    '— новый пункт. На пустом последнем пункте — выход из списка.': 'adds an item. On an empty last item, it ends the list.',
    'Данные и настройки': 'Output and settings', 'Настройки': 'Settings',
    'Сбросить настройки': 'Reset settings', 'Новые списки': 'New lists',
    'Параметры применятся при добавлении списка.': 'These defaults apply when you add a list.',
    'Тип': 'Type', 'Цвет': 'Color', 'Размер': 'Size', 'Меню блока': 'Block menu',
    'Выберите варианты и измените их порядок.': 'Choose the available options and their order.',
    'Все параметры списка заданы в настройках.': 'All list options are fixed in Settings.',
    'Параметры меню': 'Menu options', 'Пользовательские стили': 'Custom styles',
    'Конфигурация': 'Configuration', 'Копировать код': 'Copy code', 'Копировать CSS': 'Copy CSS',
    'Копировать JSON': 'Copy JSON', 'Копировать': 'Copy',
    'Вывод JSON': 'JSON output', 'Блок': 'Block', 'Документ': 'Document', 'Данные Editor.js': 'Editor.js data',
    'Загрузка…': 'Loading…', 'Вернуть исходные списки?': 'Restore the sample lists?',
    'Текущие изменения будут потеряны.': 'Your edits will be lost.', 'Отмена': 'Cancel',
    'Выберите список в редакторе, чтобы увидеть его данные. При перезагрузке правки сбросятся.':
        'Select a list to inspect its data. Reloading the page resets the example.',
}

// Bind the static demo labels once, before Editor.js creates any user content.
const bindings: Array<() => void> = []
for (const element of document.querySelectorAll('body *')) {
    for (const attr of ['title', 'aria-label']) {
        const key = element.getAttribute(attr)
        if (key && english[key]) bindings.push(() => element.setAttribute(attr, en ? english[key] : key))
    }
    for (const node of element.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE) continue
        const original = node.textContent!
        const key = original.trim()
        if (english[key]) bindings.push(() => node.textContent = en ? original.replace(key, english[key]) : original)
    }
}

export function localize(useEnglish = en) {
    en = useEnglish
    document.documentElement.lang = en ? 'en' : 'ru'
    const switcher = document.querySelector<HTMLAnchorElement>('#language')!
    switcher.lang = en ? 'ru' : 'en'
    switcher.href = '?lang=' + switcher.lang
    switcher.textContent = switcher.lang.toUpperCase()
    switcher.setAttribute('aria-label', en ? 'Русский' : 'English')
    for (const update of bindings) update()
}
