import type { FormState } from "@/lib/types";

/** Mensaje de error o de éxito que devuelve una Server Action. */
export function FormMessages({ state }: { state: FormState }) {
  return (
    <>
      {state.error && (
        <p role="alert" className="error">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p role="status" className="ok">
          {state.ok}
        </p>
      )}
    </>
  );
}
