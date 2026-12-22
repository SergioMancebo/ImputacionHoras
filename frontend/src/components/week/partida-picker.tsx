"use client";

import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { searchPartidas } from "@/lib/matrix";
import type { PartidaRef } from "@/lib/types";

import { besideStyle } from "./floating";

/** Más opciones que estas no se leen: se pide afinar la búsqueda. */
const MAX_OPTIONS = 80;

/** Buscador de partida por código, descripción, capítulo o proyecto. */
export function PartidaPicker({
  options,
  current,
  label,
  onChoose,
}: {
  options: PartidaRef[];
  current?: PartidaRef;
  label: string;
  onChoose: (partida: PartidaRef) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const [active, setActive] = useState(0);

  const found = anchor ? searchPartidas(options, query ?? "") : [];
  const shown = found.slice(0, MAX_OPTIONS);

  const open = () => {
    setAnchor(input.current?.getBoundingClientRect() ?? null);
    setActive(0);
  };
  const close = () => {
    setAnchor(null);
    setQuery(null);
  };
  function choose(partida: PartidaRef) {
    close();
    onChoose(partida);
  }
  function move(step: number) {
    const next = Math.max(0, Math.min(shown.length - 1, active + step));
    setActive(next);
    document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: "nearest" });
  }

  return (
    <>
      <input
        ref={input}
        role="combobox"
        aria-expanded={anchor !== null}
        aria-controls={`${id}-list`}
        aria-activedescendant={anchor && shown.length > 0 ? `${id}-${active}` : undefined}
        aria-autocomplete="list"
        aria-label={label}
        autoComplete="off"
        className={current ? "code" : "code empty"}
        placeholder="Código"
        value={query ?? current?.partida_codigo ?? ""}
        onClick={open}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          setQuery(event.target.value);
          open();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (anchor) move(event.key === "ArrowDown" ? 1 : -1);
            else open();
          } else if (event.key === "Enter") {
            event.preventDefault();
            if (!anchor) open();
            else if (shown[active]) choose(shown[active]);
          } else if (event.key === "Escape") {
            close();
          }
        }}
        onBlur={() => {
          // Al salir con un código completo y único, se elige sin tener que pulsar Enter.
          const code = query?.trim();
          const exact = code ? options.filter((p) => p.partida_codigo === code) : [];
          if (exact.length === 1) choose(exact[0]);
          else close();
        }}
      />
      {anchor &&
        createPortal(
          <div
            className="floating picker"
            style={besideStyle(anchor, 460)}
            onMouseDown={(event) => event.preventDefault()}
          >
            <ul role="listbox" id={`${id}-list`} aria-label="Partidas">
              {shown.map((p, i) => {
                const previous = shown[i - 1];
                const heading =
                  previous?.chapter_id !== p.chapter_id
                    ? `${p.project_nombre} › ${p.chapter_codigo} · ${p.chapter_descripcion}`
                    : null;
                return (
                  <li key={p.partida_id} role="presentation">
                    {heading && <span className="picker-chapter">{heading}</span>}
                    <div
                      role="option"
                      id={`${id}-${i}`}
                      aria-selected={i === active}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => choose(p)}
                    >
                      <b>{p.partida_codigo}</b> {p.partida_descripcion}
                    </div>
                  </li>
                );
              })}
            </ul>
            {found.length === 0 && <p>Sin partidas libres que coincidan</p>}
            {found.length > shown.length && (
              <p>y {found.length - shown.length} más: escribe para afinar</p>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
