import { useRef, type TouchEvent } from 'react'

export function useDivisionSwipe(
  items: { category: string }[],
  active: string | undefined,
  choose: (category: string) => void,
) {
  const start = useRef<[number, number] | null>(null)
  return {
    onTouchStart(e: TouchEvent) {
      const x = e.touches[0]
      start.current =
        e.touches.length === 1 &&
        x.clientX > 24 &&
        x.clientX < window.innerWidth - 24 &&
        !(e.target as HTMLElement).closest(
          'select,button,input,textarea,.chip-scroll,[role=slider],.overflow-x-auto',
        )
          ? [x.clientX, x.clientY]
          : null
    },
    onTouchEnd(e: TouchEvent) {
      const initial = start.current
      start.current = null
      if (!initial || e.touches.length || !active) return
      const dx = e.changedTouches[0].clientX - initial[0],
        dy = e.changedTouches[0].clientY - initial[1]
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return
      const index = items.findIndex((x) => x.category === active)
      const next = items[index + (dx < 0 ? 1 : -1)]
      if (index >= 0 && next) choose(next.category)
    },
    onTouchCancel() {
      start.current = null
    },
  }
}
