import { Suspense } from "react";

import { AuthedPage, PageLoading } from "@/components/authed-page";
import { apiFetch } from "@/lib/api";
import type { User } from "@/lib/types";

import { CreateUserForm } from "./create-user-form";
import { UserRow } from "./user-row";

async function UsersTable({ me }: { me: User }) {
  const result = await apiFetch<User[]>("/users");
  if (!result.ok) {
    return (
      <p role="alert" className="error">
        {result.error}
      </p>
    );
  }
  return (
    <div className="table-scroll">
      <table className="table" aria-label="Usuarios">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Email</th>
            <th>Rol</th>
            <th>Jornada (h)</th>
            <th>Estado</th>
            <th>Nueva contraseña</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {result.data.map((user) => (
            <UserRow key={user.id} user={user} isSelf={user.id === me.id} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function UsersPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <AuthedPage adminOnly>
        {(me) => (
          <>
            <h1>Usuarios</h1>
            <h2>Nuevo usuario</h2>
            <CreateUserForm />
            <h2>Equipo</h2>
            <UsersTable me={me} />
          </>
        )}
      </AuthedPage>
    </Suspense>
  );
}
