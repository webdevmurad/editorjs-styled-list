import EditorJS from '@editorjs/editorjs'
import { ListPlugin } from 'editorjs-styled-list'
import 'editorjs-styled-list/style.css'

new EditorJS({ holder: 'editor', tools: { list: ListPlugin } })
