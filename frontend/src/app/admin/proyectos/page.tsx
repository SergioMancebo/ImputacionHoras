import { Suspense } from "react";

import { AuthedPage, PageLoading } from "@/components/authed-page";
import { apiFetch } from "@/lib/api";
import type { Project } from "@/lib/types";

import { CreateProjectForm } from "./create-project-form";
import { ProjectCard } from "./project-card";

async function ProjectList() {
  const result = await apiFetch<Project[]>("/projects");
  if (!result.ok) {
    return (
      <p role="alert" className="error">
        {result.error}
      </p>
    );
  }
  if (result.data.length === 0) return <p>Todavía no hay proyectos.</p>;
  return (
    <div className="stack">
      {result.data.map((project) => (
        <ProjectCard key={project.id} project={project} />
      ))}
    </div>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <AuthedPage adminOnly>
        {() => (
          <>
            <h1>Proyectos y tareas</h1>
            <h2>Nuevo proyecto</h2>
            <CreateProjectForm />
            <h2>Catálogo</h2>
            <ProjectList />
          </>
        )}
      </AuthedPage>
    </Suspense>
  );
}
