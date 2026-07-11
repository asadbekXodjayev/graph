'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { registry } from '@/plugins/registry';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-store';
import type { GraphCategory } from '@graphforge/core';
import type { ProjectDto } from '@graphforge/api-contracts';
import styles from './dashboard.module.css';

const CATEGORIES: Array<{ id: GraphCategory; label: string }> = [
  { id: 'network', label: 'Network & Infrastructure' },
  { id: 'software', label: 'Software Engineering' },
  { id: 'cs-theory', label: 'CS Theory & Logic' },
  { id: 'hardware', label: 'Hardware & Electrical' },
  { id: 'business', label: 'Business & Workflow' },
];

function pluginLabel(pluginId: string): string {
  const p = registry.get(pluginId);
  return p?.i18n?.['en']?.[p.meta.label] ?? pluginId;
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, tokens, logout } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [projects, setProjects] = useState<ProjectDto[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted) return;
    if (!tokens) {
      router.replace('/login?next=/dashboard');
      return;
    }
    api
      .listProjects(tokens.accessToken)
      .then(setProjects)
      .catch(() => setProjects([]));
  }, [mounted, tokens, router]);

  async function create(pluginId: string) {
    if (!tokens || busy) return;
    setBusy(true);
    try {
      const project = await api.createProject(tokens.accessToken, {
        title: `Untitled ${pluginLabel(pluginId).toLowerCase()}`,
        pluginId,
      });
      router.push(`/p/${project.id}`);
    } finally {
      setBusy(false);
    }
  }

  if (!mounted || !tokens) return <div className={styles.loading}>Loading…</div>;

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>GraphForge</div>
        <nav className={styles.nav}>
          {CATEGORIES.map((cat) => {
            const plugins = registry.byCategory(cat.id);
            return (
              <div key={cat.id} className={styles.category}>
                <div className={styles.categoryLabel}>{cat.label}</div>
                {plugins.length === 0 ? (
                  <div className={styles.soon}>Coming soon</div>
                ) : (
                  plugins.map((p) => (
                    <button
                      key={p.id}
                      className={styles.typeBtn}
                      onClick={() => create(p.id)}
                      disabled={busy}
                    >
                      {pluginLabel(p.id)}
                    </button>
                  ))
                )}
              </div>
            );
          })}
        </nav>
        <div className={styles.userRow}>
          <span className={styles.userEmail}>{user?.email}</span>
          <button
            className={styles.logout}
            onClick={() => {
              logout();
              router.replace('/login');
            }}
          >
            Sign out
          </button>
        </div>
      </aside>

      <main className={styles.main}>
        <header className={styles.head}>
          <h1 className={styles.title}>My Projects</h1>
          <button className={styles.newBtn} onClick={() => create('flowchart')} disabled={busy}>
            + New flowchart
          </button>
        </header>

        {projects === null ? (
          <p className={styles.hint}>Loading projects…</p>
        ) : projects.length === 0 ? (
          <div className={styles.empty}>
            <p>No projects yet.</p>
            <p className={styles.hint}>Pick a graph type from the sidebar to start.</p>
          </div>
        ) : (
          <div className={styles.grid}>
            {projects.map((p) => (
              <button key={p.id} className={styles.card} onClick={() => router.push(`/p/${p.id}`)}>
                <div className={styles.cardThumb} aria-hidden="true" />
                <div className={styles.cardTitle}>{p.title}</div>
                <div className={styles.cardMeta}>{pluginLabel(p.pluginId)}</div>
              </button>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
