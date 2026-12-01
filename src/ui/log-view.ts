import { colorFromId } from '../core/identity'
import type { ChatLine } from '../core/types'
import { copy, newMessageLabel } from './copy'
import { el, formatTime } from './dom'
import { splitLinks } from './linkify'
import { isNearBottom } from './scroll'
import { isStamp } from './stickers'

export class LogView {
  readonly el: HTMLElement
  private scroller: HTMLElement
  private jump: HTMLButtonElement
  private nodes = new Map<string, HTMLElement>()
  private below = 0
  private scrollQueued = false

  constructor(private onResend?: (id: string) => void) {
    this.scroller = el('div', {
      class: 'log',
      role: 'log',
      'aria-live': 'polite',
      'aria-relevant': 'additions',
    })
    this.jump = el('button', { class: 'jump-latest hidden', type: 'button' }, [copy.newMessages]) as HTMLButtonElement
    this.jump.addEventListener('click', () => {
      this.clearJump()
      this.scrollToEnd(true)
    })
    this.scroller.addEventListener(
      'scroll',
      () => {
        if (this.atBottom()) this.clearJump()
      },
      { passive: true },
    )
    this.el = el('div', { class: 'log-wrap' }, [this.scroller, this.jump])
  }

  get size(): number {
    return this.nodes.size
  }

  reset(lines: ChatLine[]): void {
    this.scroller.replaceChildren()
    this.nodes.clear()
    this.clearJump()
    const frag = document.createDocumentFragment()
    for (const line of lines) {
      const node = renderLine(line, this.onResend)
      this.nodes.set(line.id, node)
      frag.append(node)
    }
    this.scroller.append(frag)
    this.scrollToEnd(true)
  }

  append(line: ChatLine, stick = true): void {
    const existing = this.nodes.get(line.id)
    const follow = stick && ((line.kind === 'chat' && line.self) || this.atBottom())
    if (existing) {
      const next = patchLine(existing, line, this.onResend)
      if (next !== existing) this.nodes.set(line.id, next)
    } else {
      const node = renderLine(line, this.onResend)
      this.nodes.set(line.id, node)
      this.scroller.append(node)
    }
    if (follow) {
      this.clearJump()
      this.scrollToEnd(false)
      return
    }
    if (!existing) this.noteBelow()
  }

  private atBottom(): boolean {
    return isNearBottom(this.scroller.scrollTop, this.scroller.scrollHeight, this.scroller.clientHeight)
  }

  private noteBelow(): void {
    this.below += 1
    this.jump.textContent = newMessageLabel(this.below)
    this.jump.classList.remove('hidden')
  }

  private clearJump(): void {
    this.below = 0
    this.jump.classList.add('hidden')
  }

  private scrollToEnd(immediate: boolean): void {
    const node = this.scroller
    if (immediate) {
      this.scrollQueued = false
      node.scrollTop = node.scrollHeight
      return
    }
    if (this.scrollQueued) return
    this.scrollQueued = true
    requestAnimationFrame(() => {
      this.scrollQueued = false
      node.scrollTop = node.scrollHeight
    })
  }
}

function nickLabel(line: Extract<ChatLine, { kind: 'chat' }>): HTMLElement {
  const nick = el('b', {}, [line.nick])
  if (!line.self) nick.style.color = colorFromId(line.fromId)
  return nick
}

function bubbleClass(line: Extract<ChatLine, { kind: 'chat' }>): string {
  const stamp = isStamp(line.text)
  return `bubble${line.self ? ' self' : ''}${stamp ? ' stamp' : ''}${line.delivery === 'failed' ? ' failed' : ''}`
}

function renderLine(line: ChatLine, onResend?: (id: string) => void): HTMLElement {
  if (line.kind === 'system') {
    return el('div', { class: 'system', 'data-id': line.id }, [line.text])
  }
  const slot = el('span', { class: 'delivery-slot' })
  paintDelivery(slot, line, onResend)
  const node = el(
    'article',
    { class: bubbleClass(line), 'data-id': line.id },
    [
      el('header', {}, [
        nickLabel(line),
        el('time', { dateTime: new Date(line.ts).toISOString() }, [formatTime(line.ts)]),
        slot,
      ]),
      el('p', {}, isStamp(line.text) ? [line.text] : nodesFromText(line.text)),
    ],
  )
  node.dataset.delivery = line.delivery ?? ''
  if (line.self && onResend) {
    node.addEventListener('click', (event) => {
      if (node.dataset.delivery !== 'failed') return
      if ((event.target as HTMLElement).closest('a, button')) return
      onResend(line.id)
    })
  }
  return node
}

function patchLine(node: HTMLElement, line: ChatLine, onResend?: (id: string) => void): HTMLElement {
  if (line.kind !== 'chat' || !node.classList.contains('bubble')) {
    const next = renderLine(line, onResend)
    node.replaceWith(next)
    return next
  }
  const paragraph = node.querySelector('p')
  if (!paragraph || paragraph.textContent !== line.text) {
    const next = renderLine(line, onResend)
    node.replaceWith(next)
    return next
  }
  node.className = bubbleClass(line)
  node.dataset.delivery = line.delivery ?? ''
  const nick = node.querySelector('header b')
  if (nick && nick.textContent !== line.nick) nick.textContent = line.nick
  const slot = node.querySelector('.delivery-slot')
  if (slot) paintDelivery(slot, line, onResend)
  return node
}

function paintDelivery(slot: Element, line: Extract<ChatLine, { kind: 'chat' }>, onResend?: (id: string) => void): void {
  const mark = deliveryMark(line, onResend)
  if (!mark) {
    slot.replaceChildren()
    slot.setAttribute('hidden', '')
    return
  }
  slot.removeAttribute('hidden')
  slot.replaceChildren(mark)
}

function nodesFromText(text: string): Array<Node | string> {
  return splitLinks(text).map((part) => {
    if (part.type === 'text') return part.value
    const link = el('a', { href: part.href, target: '_blank', rel: 'noreferrer noopener' }, [part.value])
    link.addEventListener('click', (event) => event.stopPropagation())
    return link
  })
}

function deliveryMark(line: Extract<ChatLine, { kind: 'chat' }>, onResend?: (id: string) => void): HTMLElement | null {
  if (!line.self || !line.delivery) return null
  if (line.delivery === 'acked') return el('span', { class: 'delivery' }, [copy.delivered])
  if (line.delivery === 'pending') return el('span', { class: 'delivery pending' }, [copy.sending])
  const button = el('button', { class: 'delivery fail', type: 'button', title: copy.resend }, [copy.undelivered])
  button.addEventListener('click', (event) => {
    event.stopPropagation()
    onResend?.(line.id)
  })
  return button
}
