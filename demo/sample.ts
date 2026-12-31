import type { OutputData } from '@editorjs/editorjs'
import { en } from './language'

export const sample = (): OutputData => ({
    blocks: [
        {
            id: 'jOk_-yayoJ', type: 'list',
            data: {
                style: 'ordered', color: 'black', size: 'default',
                items: en ? ['Walk through Karaköy', 'Cross Galata Bridge', 'Visit the Spice Bazaar']
                    : ['Прогуляться по Каракёю', 'Перейти Галатский мост', 'Заглянуть на Египетский базар'],
            },
        },
        {
            id: 'CffCtVnrsA', type: 'list',
            data: {
                style: 'unordered', color: 'orange', size: 'big',
                items: en ? ['Ferry across the Bosphorus', 'Sunset on the Moda waterfront']
                    : ['Паром через Босфор', 'Закат на набережной Мода'],
            },
        },
        {
            id: 'wf5B_7q6Q1', type: 'list',
            data: {
                style: 'unordered', color: 'green', size: 'default',
                items: en ? ['Top up the transit card', 'Pack a light jacket', 'Check the ferry schedule']
                    : ['Пополнить транспортную карту', 'Взять лёгкую куртку', 'Проверить расписание паромов'],
            },
        },
    ],
})
