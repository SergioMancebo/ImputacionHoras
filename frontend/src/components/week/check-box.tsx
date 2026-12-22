/** Casilla de selección de un grupo de imputaciones: marcada, a medias o vacía. */
export function CheckBox({
  ids,
  selected,
  onToggle,
  label,
  tabbable = true,
}: {
  ids: number[];
  selected: Set<number>;
  onToggle: (ids: number[]) => void;
  label: string;
  tabbable?: boolean;
}) {
  const count = ids.filter((id) => selected.has(id)).length;
  return (
    <input
      type="checkbox"
      className="pick"
      checked={count > 0 && count === ids.length}
      ref={(box) => {
        if (box) box.indeterminate = count > 0 && count < ids.length;
      }}
      onChange={() => onToggle(ids)}
      aria-label={label}
      tabIndex={tabbable ? undefined : -1}
    />
  );
}

export function Padlock() {
  return (
    <svg className="padlock" viewBox="0 0 10 12" fill="currentColor" aria-hidden="true">
      <path d="M2 5V3.5a3 3 0 0 1 6 0V5h.5a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-.5.5h-7a.5.5 0 0 1-.5-.5v-6a.5.5 0 0 1 .5-.5H2Zm1.2 0h3.6V3.5a1.8 1.8 0 0 0-3.6 0V5Z" />
    </svg>
  );
}
