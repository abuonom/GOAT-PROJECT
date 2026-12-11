'use client'

import { useSyncExternalStore } from 'react'
import { createMockState } from './mock'
import type { PlayoffState } from './types'

const STORAGE_KEY = 'goat.playoffs.mock.v1'

// Snapshot del server e snapshot iniziale: stesso riferimento, così l'idratazione non genera mismatch.
const INITIAL_STATE: PlayoffState = createMockState()

const listeners = new Set<() => void>()
let cached: PlayoffState | null = null

// Gli stati salvati prima delle conferme non hanno `confirmed`: si accettano e si completano in lettura.
type StoredState = Omit<PlayoffState, 'confirmed'> & { confirmed?: PlayoffState['confirmed'] }

function isStoredState(value: unknown): value is StoredState {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Partial<StoredState>
  return Array.isArray(v.rounds) && Array.isArray(v.series) && typeof v.availability === 'object' && v.availability !== null
}

function readFromStorage(): PlayoffState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return INITIAL_STATE
    const parsed: unknown = JSON.parse(raw)
    return isStoredState(parsed) ? { ...parsed, confirmed: parsed.confirmed ?? {} } : INITIAL_STATE
  } catch {
    // localStorage bloccato o JSON rovinato: si riparte dal mock.
    return INITIAL_STATE
  }
}

function getSnapshot(): PlayoffState {
  if (cached === null) cached = readFromStorage()
  return cached
}

function getServerSnapshot(): PlayoffState {
  return INITIAL_STATE
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function commit(next: PlayoffState): void {
  cached = next
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Persistenza non disponibile: il mock resta valido per la sessione corrente.
  }
  listeners.forEach(l => l())
}

/** Applica una trasformazione pura allo stato corrente (nessuna mutazione sul vecchio stato). */
export function updatePlayoffState(transform: (state: PlayoffState) => PlayoffState): void {
  commit(transform(getSnapshot()))
}

export function resetPlayoffState(): void {
  commit(createMockState())
}

export function usePlayoffState(): PlayoffState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
