import { useEffect, useState } from 'react'
import { API_BASE } from './apiBase'

const errors: Record<string, string> = {
  locked: 'This match is locked.',
  not_predictable: 'Picks are closed for this match.',
  already_redeemed: 'You already have this item.',
  out_of_stock: 'This item just sold out.',
  not_enough_points: 'You need more points.',
  needs_stamps: 'Complete the remaining venue check-ins first.',
  not_live: 'This match is no longer live.',
  no_change: 'The score cannot go below zero.',
  team_mismatch: 'Choose active teams from the same sport.',
  invalid_request: 'Check the fields and try again.',
}

export async function request<T>(path: string, options: {
  method?: 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  token?: string
  signal?: AbortSignal
} = {}): Promise<T> {
  const { token, method, body, signal } = options
  const response = await fetch(API_BASE + '/v1/' + path, {
    method, signal, cache: 'no-store',
    headers: {
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}))
    if (response.status === 401) throw new Error('Session expired. Log out and sign in again.')
    if (response.status === 403) throw new Error('Organiser access required.')
    throw new Error(errors[error] ?? 'Request failed. Refresh and try again.')
  }
  return response.status === 204 ? undefined as T : response.json()
}

// Keep the last successful response through outages, never across accounts or filters.
export function useFeed<T>(path: string | null, token?: string, interval = 0) {
  const [attempt, setAttempt] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [state, setState] = useState<{ path: string; token?: string; data?: T; error?: string }>()
  useEffect(() => {
    if (!path) return
    const key = { path, token }
    let disposed = false
    let next = 0
    let current: AbortController
    async function refresh() {
      current = new AbortController()
      const timeout = window.setTimeout(() => current.abort(), 9000)
      try {
        const data = await request<T>(key.path, { token, signal: current.signal })
        if (!disposed) setState({ ...key, data })
      } catch (e) {
        const error = e instanceof Error && e.name === 'Error' ? e.message : 'Connection lost. Please try again.'
        if (!disposed) setState(prev => ({
          ...key, error, data: prev?.path === key.path && prev.token === token ? prev.data : undefined,
        }))
      } finally {
        window.clearTimeout(timeout)
        if (!disposed) setRefreshing(false)
        if (!disposed && interval) next = window.setTimeout(refresh, interval)
      }
    }
    void refresh()
    return () => {
      disposed = true
      current.abort()
      window.clearTimeout(next)
    }
  }, [path, token, interval, attempt])

  const result = state && state.path === path && state.token === token ? state : undefined
  return { data: result?.data, error: result?.error, refreshing, retry: () => {
    setRefreshing(true)
    setAttempt(n => n + 1)
  } }
}
