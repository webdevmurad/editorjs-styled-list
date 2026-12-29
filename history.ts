// DOM changes made by a block tool are invisible to the browser's undo stack.
// Save only the affected rows, including their selection, in the same order as typing.
function snapshot(first: Element, count: number, replace: number) {
    const list = first.parentNode!
    const index = Array.prototype.indexOf.call(list.children, first)
    const rows = Array.from({ length: count }, (_, i) =>
        list.children[index + i].cloneNode(true) as HTMLLIElement)
    const selection = window.getSelection()!

    function copyPoint(node: Node | null, offset: number): [Node, number] {
        const path: number[] = []
        while (node && node.parentNode !== list) {
            const parent: ParentNode | null = node.parentNode
            if (!parent) return [rows[0], 0]
            path.push(Array.prototype.indexOf.call(parent.childNodes, node))
            node = parent
        }
        let copy: Node = rows[Array.prototype.indexOf.call(list.children, node) - index]
        if (!copy) return [rows[0], 0]
        while (path.length) copy = copy.childNodes[path.pop()!]
        return [copy, offset]
    }

    return {
        index, rows, replace,
        start: copyPoint(selection.anchorNode, selection.anchorOffset),
        end: copyPoint(selection.focusNode, selection.focusOffset),
    }
}

type Change = ReturnType<typeof snapshot>

export class ListHistory {
    private undo: Change[] = []
    private redo: Change[] = []
    private typing?: HTMLLIElement
    private last = 0

    record(first: HTMLLIElement, count = 1, replace = 1, typing = false) {
        const now = Date.now()
        if (!typing || first !== this.typing || now - this.last > 750) {
            this.undo.push(snapshot(first, count, replace))
            if (this.undo.length > 50) this.undo.shift()
        }
        this.redo.length = 0
        this.typing = typing ? first : undefined
        this.last = now
    }

    restore(list: HTMLElement, forward: boolean, event: Event) {
        const from = forward ? this.redo : this.undo
        const to = forward ? this.undo : this.redo
        if (!from.length && !to.length) return
        event.preventDefault()
        event.stopPropagation()
        const change = from.pop()
        if (!change) return
        this.typing = undefined
        const { index, rows, replace, start, end } = change
        // A host application may replace DOM outside the tool's input handlers.
        if (index + replace > list.children.length) {
            this.undo.length = this.redo.length = 0
            return
        }
        const first = list.children[index]
        to.push(snapshot(first, replace, rows.length))
        for (let i = 1; i < replace; i++) first.nextElementSibling!.remove()
        first.replaceWith(...rows)
        rows.find(row => row.contains(start[0]))!.focus()
        window.getSelection()!.setBaseAndExtent(...start, ...end)
    }
}
