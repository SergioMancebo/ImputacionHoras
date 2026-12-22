"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { deleteEntryAction, saveEntryAction, submitEntriesAction } from "@/app/week-actions";
import { hoursText, parseHours } from "@/lib/hours-input";
import { cellKey, isDraft, partidaRowKey } from "@/lib/matrix";
import type { ActionResult, PartidaRef, TimeEntry, Week } from "@/lib/types";

/** Estado que además se puede leer al momento desde la cola de guardado. */
function useLive<T>(initial: T) {
  const ref = useRef(initial);
  const [value, setValue] = useState(initial);
  const update = useCallback((change: (previous: T) => T) => {
    ref.current = change(ref.current);
    setValue(ref.current);
  }, []);
  return [value, update, ref] as const;
}

type ByCell = Record<string, string>;

function without(map: ByCell, key: string): ByCell {
  if (!(key in map)) return map;
  const copy = { ...map };
  delete copy[key];
  return copy;
}

const NO_CONNECTION = "No se ha podido guardar: revisa la conexión";

/**
 * Imputaciones de la semana y su autoguardado. Los guardados van en cola, de uno en
 * uno y con el último valor, así escribir rápido no los cruza. Lo que no se ha
 * podido guardar se queda escrito en su celda con el error.
 */
export function useWeekEntries(week: Week) {
  const [entries, setEntries, entriesRef] = useLive<TimeEntry[]>(week.entries);
  /** Texto escrito en cada celda que todavía no está guardado. */
  const [texts, setTexts, textsRef] = useLive<ByCell>({});
  const [errors, setErrors, errorsRef] = useLive<ByCell>({});
  /** Notas escritas en celdas que aún no tienen horas. */
  const [notes, setNotes, notesRef] = useLive<ByCell>({});
  /** Partidas con fila aunque no tengan horas. */
  const [added, setAdded] = useLive<PartidaRef[]>([]);
  const [pending, setPending] = useState(0);
  const [saved, setSaved] = useState(false);
  const tail = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => setEntries(() => week.entries), [week, setEntries]);

  useEffect(() => {
    if (pending === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);

  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    setPending((n) => n + 1);
    const run = tail.current.then(task).finally(() => setPending((n) => n - 1));
    tail.current = run.catch(() => undefined);
    return run;
  }

  async function call<T>(action: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
    const result = await action().catch(() => ({ error: NO_CONNECTION }));
    if (result.error === undefined) setSaved(true);
    return result;
  }

  const setText = (key: string, text: string) => setTexts((all) => ({ ...all, [key]: text }));
  const setError = (key: string, error: string | null) =>
    setErrors((all) => (error ? { ...all, [key]: error } : without(all, key)));
  const setNote = (key: string, note: string) =>
    setNotes((all) => (note ? { ...all, [key]: note } : without(all, key)));
  const keepRow = (partida: PartidaRef) =>
    setAdded((all) =>
      all.some((p) => p.partida_id === partida.partida_id) ? all : [...all, partida],
    );

  /** Crea (id null) o cambia una imputación. Devuelve el error, si lo hay. */
  async function save(id: number | null, input: Parameters<typeof saveEntryAction>[1]) {
    const result = await call(() => saveEntryAction(id, input));
    if (result.error !== undefined) return result.error;
    const { entry } = result.data;
    setEntries((all) =>
      all.some((e) => e.id === entry.id)
        ? all.map((e) => (e.id === entry.id ? entry : e))
        : [...all, entry],
    );
    return null;
  }

  async function erase(entry: TimeEntry) {
    const result = await call(() => deleteEntryAction(entry.id));
    if (result.error !== undefined) return result.error;
    keepRow(entry); // la fila no desaparece mientras se está en ella
    setEntries((all) => all.filter((e) => e.id !== entry.id));
    return null;
  }

  /** Guarda lo escrito en una celda: crea, cambia o, si se ha vaciado, borra. */
  function commitCell(partidaId: number, date: string) {
    const key = cellKey(partidaRowKey(partidaId), date);
    const text = textsRef.current[key];
    if (text === undefined) return;
    const parsed = parseHours(text);
    if (!parsed.ok) return setError(key, parsed.error);
    const { hours } = parsed;
    const inCell = () =>
      entriesRef.current.filter((e) => e.partida_id === partidaId && e.date === date);
    const unchanged = (cell: TimeEntry[]) => hours === (cell[0] ? Number(cell[0].hours) : null);
    if (pending === 0 && inCell().length < 2 && unchanged(inCell())) {
      setTexts((all) => without(all, key));
      return setError(key, null);
    }
    setError(key, null);
    void enqueue(async () => {
      const cell = inCell();
      const [current] = cell;
      let error: string | null = null;
      // Con varias imputaciones, o ya enviada, se edita en el detalle y no aquí.
      const editable = cell.length === 0 || (cell.length === 1 && isDraft(current));
      if (editable && !unchanged(cell)) {
        if (hours === null) {
          error = await erase(current);
          if (!error && current.description) setNote(key, current.description);
        } else {
          error = await save(current?.id ?? null, {
            date,
            partida_id: partidaId,
            hours: String(hours),
            description: current?.description ?? notesRef.current[key] ?? "",
          });
          if (!error) setNote(key, "");
        }
      }
      setError(key, error);
      // Si mientras tanto se ha escrito otra cosa, no se pisa.
      if (!error) setTexts((all) => (all[key] === text ? without(all, key) : all));
    });
  }

  /** Deja una celda sin partida con el formato de siempre, o con su error. */
  function checkBlankCell(key: string) {
    const text = textsRef.current[key];
    if (text === undefined) return;
    const parsed = parseHours(text);
    setError(key, parsed.ok ? null : parsed.error);
    if (!parsed.ok) return;
    const { hours } = parsed;
    setTexts((all) => (hours === null ? without(all, key) : { ...all, [key]: hoursText(hours) }));
  }

  /** Cambia horas o nota de una imputación, desde el detalle de la celda. */
  function updateEntry(id: number, change: { hours?: number; description?: string }) {
    return enqueue(async () => {
      const entry = entriesRef.current.find((e) => e.id === id);
      if (!entry) return "La imputación ya no existe";
      return save(id, {
        date: entry.date,
        partida_id: entry.partida_id,
        hours: String(change.hours ?? entry.hours),
        description: change.description ?? entry.description,
      });
    });
  }

  function addEntry(partidaId: number, date: string, hours: number, description: string) {
    return enqueue(() =>
      save(null, { date, partida_id: partidaId, hours: String(hours), description }),
    );
  }

  const removeEntry = (entry: TimeEntry) => enqueue(() => erase(entry));

  /**
   * Elige la partida de una fila. En una fila vacía guarda las horas que ya tuviera
   * escritas; en una con imputaciones, las pasa todas a la partida nueva.
   */
  function choosePartida(rowKey: string, partida: PartidaRef, days: string[], from?: PartidaRef) {
    const target = partidaRowKey(partida.partida_id);
    const move = (all: ByCell) => {
      const next = { ...all };
      for (const day of days) {
        const text = next[cellKey(rowKey, day)];
        delete next[cellKey(rowKey, day)];
        if (text !== undefined) next[cellKey(target, day)] = text;
      }
      return next;
    };
    setTexts(move);
    setErrors(move);
    setNotes(move);
    keepRow(partida);
    if (from) {
      setAdded((all) => all.filter((p) => p.partida_id !== from.partida_id));
      void enqueue(async () => {
        for (const entry of entriesRef.current.filter((e) => e.partida_id === from.partida_id)) {
          const error = await save(entry.id, {
            date: entry.date,
            partida_id: partida.partida_id,
            hours: entry.hours,
            description: entry.description,
          });
          if (error) return setError(cellKey(partidaRowKey(from.partida_id), entry.date), error);
        }
      });
    }
    for (const day of days) commitCell(partida.partida_id, day);
  }

  /** Envía solo esas imputaciones, cuando acaben los guardados en marcha. */
  function submit(ids: number[]): Promise<string | null> {
    return enqueue(async () => {
      const chosen = entriesRef.current.filter((e) => ids.includes(e.id) && isDraft(e));
      const wrong = chosen.some(
        (e) => cellKey(partidaRowKey(e.partida_id), e.date) in errorsRef.current,
      );
      if (wrong) return "Corrige antes las celdas seleccionadas que tienen un error";
      if (chosen.length === 0) return "No queda ninguna imputación en borrador seleccionada";
      const result = await call(() => submitEntriesAction(chosen.map((e) => e.id)));
      if (result.error !== undefined) return result.error;
      const { ids: sent, status, submitted_at } = result.data;
      setEntries((all) =>
        all.map((e) => (sent.includes(e.id) ? { ...e, status, submitted_at } : e)),
      );
      return null;
    });
  }

  /** Espera a que termine todo lo que está en cola. */
  const idle = () => tail.current;

  return {
    entries,
    texts,
    errors,
    notes,
    added,
    pending: pending > 0,
    saved,
    setText,
    setNote,
    commitCell,
    checkBlankCell,
    updateEntry,
    addEntry,
    removeEntry,
    choosePartida,
    submit,
    idle,
  };
}

export type WeekEntries = ReturnType<typeof useWeekEntries>;
