import "./catalog.css";

import Link from "next/link";
import { Suspense } from "react";

import { AuthedPage, PageLoading } from "@/components/authed-page";
import { apiFetch } from "@/lib/api";
import type { Project } from "@/lib/types";

import { CreateProjectForm } from "./create-project-form";
import { ProjectDetail } from "./project-detail";

async function Catalog({ proyecto }: { proyecto: unknown }) {
  const result = await apiFetch<Project[]>("/projects");
  if (!result.ok) {
    return (
      <p role="alert" className="error">
        {result.error}
      </p>
    );
  }
  const projects = result.data;
  if (projects.length === 0) return <p>Todavía no hay proyectos.</p>;
  const current = projects.find((p) => String(p.id) === proyecto) ?? projects[0];
  return (
    <div className="catalog">
      <nav aria-label="Proyectos" className="card catalog-list">
        {projects.map((project) => (
          <Link
            key={project.id}
            href={`/admin/proyectos?proyecto=${project.id}`}
            aria-current={project.id === current.id ? "page" : undefined}
          >
            {project.nombre}
            {!project.activo && <span className="badge inactive-tag">inactivo</span>}
            <small>{project.cliente_departamento}</small>
          </Link>
        ))}
      </nav>
      <ProjectDetail key={current.id} project={current} />
    </div>
  );
}

async function ProjectsPage({ searchParams }: PageProps<"/admin/proyectos">) {
  const { proyecto } = await searchParams;
  return (
    <AuthedPage adminOnly>
      {() => (
        <>
          <h1>Proyectos, capítulos y partidas</h1>
          <h2>Nuevo proyecto</h2>
          <CreateProjectForm />
          <h2>Catálogo</h2>
          <Catalog proyecto={proyecto} />
        </>
      )}
    </AuthedPage>
  );
}

export default function Page(props: PageProps<"/admin/proyectos">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <ProjectsPage {...props} />
    </Suspense>
  );
}
