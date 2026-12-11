import { useSyncExternalStore } from 'react'

const key = 'vektor:hide-spoilers'

function subscribe(callback: () => void) {
  window.addEventListener(key, callback)
  window.addEventListener('storage', callback)
  return () => {
    window.removeEventListener(key, callback)
    window.removeEventListener('storage', callback)
  }
}

function snapshot() {
  return localStorage.getItem(key) === '1'
}

export function useSpoilers() {
  return useSyncExternalStore(subscribe, snapshot, () => false)
}

export function setHideSpoilers(value: boolean) {
  localStorage.setItem(key, value ? '1' : '0')
  window.dispatchEvent(new Event(key))
}
