<script lang="ts">
  import { projectStore } from '$lib/projects/projectStore.svelte';

  export let onSave: () => Record<string, any>;
  export let onLoad: (settings: Record<string, any>) => boolean;
  export let onToast: (message: string, tone: 'success' | 'error' | 'info') => void;

  // ── Local state ──────────────────────────────────────────────────────────────
  let newProjectName = '';
  let newDesignName  = '';
  let showNewProject = false;

  let editingProjectId   = '';
  let editingProjectName = '';
  let editingDesignId    = '';
  let editingDesignName  = '';

  // ── Reactive ─────────────────────────────────────────────────────────────────
  $: projects     = projectStore.projects;
  $: activeProject = projectStore.activeProject;

  // ── Helpers ──────────────────────────────────────────────────────────────────
  function designTypeBadge(s: Record<string, any>): string {
    return (s?.qrType || s?.dataType || 'QR').slice(0, 8).toUpperCase();
  }

  function designPreview(s: Record<string, any>): string {
    const raw = s?.payloadPreview || s?.qrData || s?.wifiSsid || s?.vCardFirst || s?.emailTo || s?.phoneNum || '';
    if (!raw) return '—';
    return raw.length > 30 ? raw.slice(0, 30) + '…' : raw;
  }

  // ── Project actions ──────────────────────────────────────────────────────────
  function handleCreateProject() {
    const name = newProjectName.trim();
    if (!name) { onToast('Enter a project name.', 'error'); return; }
    projectStore.createProject(name);
    newProjectName = '';
    showNewProject  = false;
    onToast('Project created.', 'success');
  }

  function startRenameProject(id: string, name: string) {
    editingProjectId   = id;
    editingProjectName = name;
  }

  function commitRenameProject(id: string) {
    const name = editingProjectName.trim();
    if (name) { projectStore.renameProject(id, name); onToast('Project renamed.', 'info'); }
    editingProjectId   = '';
    editingProjectName = '';
  }

  function handleDeleteProject(id: string, name: string) {
    if (!confirm(`Delete project "${name}" and all its saved designs?`)) return;
    projectStore.deleteProject(id);
    onToast('Project deleted.', 'info');
  }

  // ── Design actions ───────────────────────────────────────────────────────────
  function handleSaveDesign() {
    const id = projectStore.activeProjectId;
    if (!id) { onToast('Open a project first.', 'error'); return; }
    const settings = onSave();
    const name = newDesignName.trim() ||
      `Design ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    projectStore.saveDesign(id, name, settings);
    newDesignName = '';
    onToast('Design saved.', 'success');
  }

  function handleLoadDesign(settings: Record<string, any>) {
    const ok = onLoad(settings.designSnapshot || settings.settings || settings);
    if (ok) onToast('Design loaded.', 'info');
  }

  function handleDuplicateDesign(projectId: string, designId: string) {
    projectStore.duplicateDesign(projectId, designId);
    onToast('Design duplicated.', 'info');
  }

  function startRenameDesign(id: string, name: string) {
    editingDesignId   = id;
    editingDesignName = name;
  }

  function commitRenameDesign(projectId: string, designId: string) {
    const name = editingDesignName.trim();
    if (name) { projectStore.renameDesign(projectId, designId, name); onToast('Design renamed.', 'info'); }
    editingDesignId   = '';
    editingDesignName = '';
  }

  function handleDeleteDesign(projectId: string, designId: string, name: string) {
    if (!confirm(`Delete design "${name}"?`)) return;
    projectStore.deleteDesign(projectId, designId);
    onToast('Design removed.', 'info');
  }
</script>

<!-- ─────────────────────────────────────────────────────────────────────────── -->
<fieldset class="panel section-card advanced-tool-card pl-shell">
  <legend class="pl-legend">Project Library</legend>

  <!-- ── Project list ──────────────────────────────────────────────────────── -->
  <div class="pl-section-head">
    <span class="pl-section-label">Projects</span>
    <button
      type="button"
      class="pl-btn"
      aria-expanded={showNewProject}
      on:click={() => { showNewProject = !showNewProject; newProjectName = ''; }}
    >{showNewProject ? 'Cancel' : '+ New Project'}</button>
  </div>

  {#if showNewProject}
    <div class="pl-inline-row">
      <input
        type="text"
        class="pl-input"
        bind:value={newProjectName}
        placeholder="Project name…"
        aria-label="New project name"
        on:keydown={(e) => e.key === 'Enter' && handleCreateProject()}
      />
      <button type="button" class="pl-btn pl-btn--primary" on:click={handleCreateProject}>
        Create
      </button>
    </div>
  {/if}

  {#if projects.length}
    <div class="pl-project-list">
      {#each projects as project (project.id)}
        {@const isActive = project.id === projectStore.activeProjectId}
        <div class="pl-project-card" class:pl-project-card--active={isActive}>

          {#if editingProjectId === project.id}
            <!-- Inline rename input -->
            <div class="pl-inline-row pl-rename-row">
              <input
                type="text"
                class="pl-input pl-input--compact"
                bind:value={editingProjectName}
                aria-label="Rename project"
                on:keydown={(e) => e.key === 'Enter' && commitRenameProject(project.id)}
                on:blur={() => commitRenameProject(project.id)}
              />
              <button type="button" class="pl-btn pl-btn--primary pl-btn--sm"
                on:click={() => commitRenameProject(project.id)}>OK</button>
            </div>
          {:else}
            <div class="pl-project-info">
              <div class="pl-project-meta">
                {#if isActive}
                  <span class="pl-active-badge">ACTIVE</span>
                {/if}
                <strong class="pl-project-name">{project.name}</strong>
                <span class="pl-project-sub">
                  {project.designs.length} design{project.designs.length !== 1 ? 's' : ''} · {project.createdAt}
                </span>
              </div>
              <div class="pl-project-actions">
                {#if !isActive}
                  <button
                    type="button"
                    class="pl-btn pl-btn--sm"
                    aria-label="Open project {project.name}"
                    on:click={() => projectStore.setActiveProject(project.id)}
                  >Open</button>
                {/if}
                <button
                  type="button"
                  class="pl-btn pl-btn--sm"
                  aria-label="Rename project {project.name}"
                  on:click={() => startRenameProject(project.id, project.name)}
                >Rename</button>
                <button
                  type="button"
                  class="pl-btn pl-btn--danger pl-btn--sm"
                  aria-label="Delete project {project.name}"
                  on:click={() => handleDeleteProject(project.id, project.name)}
                >Delete</button>
              </div>
            </div>
          {/if}
        </div>
      {/each}
    </div>
  {:else}
    <div class="pl-empty-state">
      <span class="pl-empty-icon" aria-hidden="true">📁</span>
      <p class="pl-empty-text">No projects yet.</p>
      <p class="pl-empty-sub">Click <strong>+ New Project</strong> to get started.</p>
    </div>
  {/if}

  <!-- ── Active project designs ─────────────────────────────────────────────── -->
  {#if activeProject}
    <div class="pl-designs-shell">

      <!-- Save current design -->
      <div class="pl-section-head pl-section-head--top-gap">
        <span class="pl-section-label pl-section-label--accent">{activeProject.name}</span>
      </div>

      <div class="pl-save-row">
        <input
          type="text"
          class="pl-input"
          bind:value={newDesignName}
          placeholder="Design name (optional)…"
          aria-label="New design name"
          on:keydown={(e) => e.key === 'Enter' && handleSaveDesign()}
        />
        <button
          type="button"
          class="pl-btn pl-btn--save"
          on:click={handleSaveDesign}
        >Save Current Design</button>
      </div>

      <!-- Saved design cards -->
      {#if activeProject.designs.length}
        <div class="pl-design-list">
          {#each activeProject.designs as design (design.id)}
            <div class="pl-design-card">

              {#if editingDesignId === design.id}
                <!-- Inline rename -->
                <div class="pl-inline-row pl-rename-row">
                  <input
                    type="text"
                    class="pl-input pl-input--compact"
                    bind:value={editingDesignName}
                    aria-label="Rename design"
                    on:keydown={(e) => e.key === 'Enter' && commitRenameDesign(activeProject.id, design.id)}
                    on:blur={() => commitRenameDesign(activeProject.id, design.id)}
                  />
                  <button type="button" class="pl-btn pl-btn--primary pl-btn--sm"
                    on:click={() => commitRenameDesign(activeProject.id, design.id)}>OK</button>
                </div>
              {:else}
                <div class="pl-design-top">
                  <span class="pl-type-badge">{designTypeBadge(design)}</span>
                  <strong class="pl-design-name">{design.name}</strong>
                </div>
                <p class="pl-design-payload">{designPreview(design)}</p>
                <div class="pl-design-footer">
                  <span class="pl-design-date">{design.createdAt}{design.qualityScore ? ` · Q ${design.qualityScore}` : ''}</span>
                  <div class="pl-design-actions">
                    <button
                      type="button"
                      class="pl-btn pl-btn--primary pl-btn--sm"
                      aria-label="Load design {design.name}"
                      on:click={() => handleLoadDesign(design)}
                    >Load</button>
                    <button
                      type="button"
                      class="pl-btn pl-btn--sm"
                      aria-label="Duplicate design {design.name}"
                      on:click={() => handleDuplicateDesign(activeProject.id, design.id)}
                    >Dup</button>
                    <button
                      type="button"
                      class="pl-btn pl-btn--sm"
                      aria-label="Rename design {design.name}"
                      on:click={() => startRenameDesign(design.id, design.name)}
                    >Rename</button>
                    <button
                      type="button"
                      class="pl-btn pl-btn--danger pl-btn--sm"
                      aria-label="Delete design {design.name}"
                      on:click={() => handleDeleteDesign(activeProject.id, design.id, design.name)}
                    >Delete</button>
                  </div>
                </div>
              {/if}

            </div>
          {/each}
        </div>
      {:else}
        <div class="pl-empty-state pl-empty-state--designs">
          <span class="pl-empty-icon" aria-hidden="true">💾</span>
          <p class="pl-empty-text">No saved designs yet.</p>
          <p class="pl-empty-sub">Save your current QR design to this project.</p>
        </div>
      {/if}

    </div>
  {/if}

</fieldset>

<style>
  /* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
  /* SHELL                                                                       */
  /* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
  .pl-shell {
    border: 1px solid rgba(107, 0, 255, 0.26) !important;
    box-shadow:
      0 0 28px rgba(0, 224, 255, 0.03),
      inset 0 1px 0 rgba(255, 255, 255, 0.03);
  }

  .pl-legend {
    font-size: 0.67rem !important;
    font-weight: 900 !important;
    letter-spacing: 0.15em !important;
    text-transform: uppercase !important;
    color: rgba(0, 224, 255, 0.52) !important;
    padding: 0 6px !important;
  }

  /* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
  /* BUTTONS — self-contained dark glass set                                     */
  /* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
  .pl-btn {
    background: #252d38;
    border: 1px solid rgba(255, 255, 255, 0.09);
    color: #8da4be;
    padding: 7px 13px;
    border-radius: 8px;
    cursor: pointer;
    font-size: 0.8rem;
    font-weight: 500;
    font-family: inherit;
    line-height: 1;
    white-space: nowrap;
    flex-shrink: 0;
    transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
  }
  .pl-btn:hover:not(:disabled) {
    background: linear-gradient(135deg, rgba(107,0,255,0.22), rgba(0,224,255,0.14));
    border-color: rgba(0, 224, 255, 0.32);
    color: #e8f4ff;
  }
  .pl-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  /* Primary accent button */
  .pl-btn--primary {
    background: linear-gradient(135deg, rgba(107,0,255,0.28) 0%, rgba(0,224,255,0.18) 50%, rgba(255,0,170,0.22) 100%);
    border-color: rgba(0, 224, 255, 0.28);
    color: #c4f0ff;
    font-weight: 700;
  }
  .pl-btn--primary:hover:not(:disabled) {
    background: linear-gradient(135deg, rgba(107,0,255,0.42) 0%, rgba(0,224,255,0.28) 50%, rgba(255,0,170,0.34) 100%);
    border-color: rgba(0, 224, 255, 0.50);
    color: #ffffff;
    box-shadow: 0 0 14px rgba(0, 224, 255, 0.12);
  }

  /* Danger button */
  .pl-btn--danger {
    background: rgba(90, 30, 38, 0.70);
    border-color: rgba(239, 68, 68, 0.22);
    color: #ffccd4;
  }
  .pl-btn--danger:hover:not(:disabled) {
    background: rgba(130, 40, 50, 0.85);
    border-color: rgba(239, 68, 68, 0.42);
    color: #ffe4e8;
    box-shadow: 0 0 10px rgba(239, 68, 68, 0.12);
  }

  /* Save full-width button */
  .pl-btn--save {
    width: 100%;
    padding: 10px 14px;
    text-align: center;
    font-size: 0.85rem;
    font-weight: 700;
    background: linear-gradient(135deg, rgba(107,0,255,0.32) 0%, rgba(0,224,255,0.20) 50%, rgba(255,0,170,0.26) 100%);
    border-color: rgba(0, 224, 255, 0.30);
    color: #c4f0ff;
    letter-spacing: 0.04em;
  }
  .pl-btn--save:hover:not(:disabled) {
    background: linear-gradient(135deg, rgba(107,0,255,0.46) 0%, rgba(0,224,255,0.30) 50%, rgba(255,0,170,0.38) 100%);
    border-color: rgba(0, 224, 255, 0.52);
    color: #ffffff;
    box-shadow: 0 0 18px rgba(0, 224, 255, 0.14);
  }

  /* Small variant */
  .pl-btn--sm {
    padding: 5px 9px;
    font-size: 0.75rem;
  }

  /* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
  /* INPUTS — dark glass, no white background                                    */
  /* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
  .pl-input {
    display: block;
    width: 100%;
    background:
      linear-gradient(#1d2130, #1d2130) padding-box,
      linear-gradient(135deg,
        rgba(107, 0, 255, 0.28),
        rgba(0, 224, 255, 0.18),
        rgba(255, 0, 170, 0.20)
      ) border-box;
    border: 1px solid transparent;
    color: #d8e8f8;
    padding: 10px 12px;
    border-radius: 8px;
    box-sizing: border-box;
    margin-bottom: 8px;
    font-size: 0.88rem;
    font-family: inherit;
    transition: box-shadow 0.18s ease, background 0.18s ease;
  }
  .pl-input:focus {
    outline: none;
    background:
      linear-gradient(#191c28, #191c28) padding-box,
      linear-gradient(135deg, #6B00FF, #00E0FF, #FF00AA) border-box;
    box-shadow: 0 0 0 3px rgba(0, 224, 255, 0.09), 0 0 22px rgba(107, 0, 255, 0.10);
  }
  .pl-input::placeholder {
    color: #374d62;
  }
  .pl-input--compact {
    padding: 7px 10px;
    font-size: 0.84rem;
    margin-bottom: 0;
    flex: 1;
    min-width: 0;
  }

  /* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
  /* SECTION HEADINGS                                                            */
  /* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
  .pl-section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }
  .pl-section-head--top-gap {
    margin-top: 16px;
  }
  .pl-section-label {
    font-size: 0.7rem;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #4a6278;
    margin: 0;
  }
  .pl-section-label--accent {
    color: rgba(0, 224, 255, 0.52);
  }

  /* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
  /* INLINE ROWS                                                                 */
  /* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
  .pl-inline-row {
    display: flex;
    gap: 6px;
    align-items: center;
    margin-bottom: 10px;
  }
  .pl-inline-row .pl-input {
    flex: 1;
    min-width: 0;
    margin-bottom: 0;
  }
  .pl-rename-row {
    margin-bottom: 0;
  }

  /* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
  /* PROJECT CARDS                                                               */
  /* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
  .pl-project-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 4px;
  }

  .pl-project-card {
    background: #0d1117;
    border: 1px solid #1e2d3d;
    border-radius: 9px;
    padding: 10px 12px;
    transition: border-color 0.16s ease, background 0.16s ease, box-shadow 0.16s ease;
  }
  .pl-project-card:hover {
    border-color: rgba(0, 224, 255, 0.18);
    background: rgba(0, 224, 255, 0.02);
  }
  .pl-project-card--active {
    border-color: rgba(0, 224, 255, 0.36) !important;
    background: rgba(0, 224, 255, 0.04) !important;
    box-shadow: inset 3px 0 0 rgba(0, 224, 255, 0.42);
  }

  .pl-project-info {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
  }
  .pl-project-meta {
    display: flex;
    flex-direction: column;
    gap: 4px;
    flex: 1;
    min-width: 0;
  }
  .pl-active-badge {
    display: inline-block;
    font-size: 0.58rem;
    font-weight: 900;
    letter-spacing: 0.14em;
    padding: 2px 6px;
    border-radius: 4px;
    background: rgba(0, 224, 255, 0.10);
    border: 1px solid rgba(0, 224, 255, 0.30);
    color: rgba(0, 224, 255, 0.80);
    align-self: flex-start;
  }
  .pl-project-name {
    color: #ddeaf8;
    font-size: 0.88rem;
    font-weight: 700;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    display: block;
  }
  .pl-project-sub {
    color: #3f5870;
    font-size: 0.72rem;
  }
  .pl-project-actions {
    display: flex;
    gap: 5px;
    flex-shrink: 0;
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  /* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
  /* DESIGNS SECTION                                                             */
  /* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
  .pl-designs-shell {
    border-top: 1px solid rgba(107, 0, 255, 0.14);
    margin-top: 12px;
    padding-top: 2px;
  }
  .pl-save-row {
    display: flex;
    flex-direction: column;
    gap: 0;
    margin-bottom: 10px;
  }
  .pl-design-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  /* ── Design card ── */
  .pl-design-card {
    background: #0a0f18;
    border: 1px solid #1a2636;
    border-radius: 9px;
    padding: 10px 12px;
    transition: border-color 0.16s ease, background 0.16s ease;
  }
  .pl-design-card:hover {
    border-color: rgba(255, 0, 170, 0.18);
    background: rgba(255, 0, 170, 0.02);
  }
  .pl-design-top {
    display: flex;
    align-items: center;
    gap: 7px;
    margin-bottom: 4px;
  }
  .pl-type-badge {
    font-size: 0.58rem;
    font-weight: 900;
    letter-spacing: 0.10em;
    padding: 2px 5px;
    border-radius: 4px;
    background: rgba(107, 0, 255, 0.18);
    border: 1px solid rgba(107, 0, 255, 0.28);
    color: rgba(190, 150, 255, 0.88);
    flex-shrink: 0;
    text-transform: uppercase;
  }
  .pl-design-name {
    color: #cddaea;
    font-size: 0.86rem;
    font-weight: 700;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .pl-design-payload {
    font-size: 0.73rem;
    color: #3a566e;
    margin: 0 0 6px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: ui-monospace, 'Cascadia Code', monospace;
  }
  .pl-design-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    flex-wrap: wrap;
  }
  .pl-design-date {
    font-size: 0.70rem;
    color: #2e4558;
    flex-shrink: 0;
  }
  .pl-design-actions {
    display: flex;
    gap: 4px;
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  /* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
  /* EMPTY STATES                                                                */
  /* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
  .pl-empty-state {
    text-align: center;
    padding: 18px 10px;
    margin-bottom: 4px;
    border-radius: 8px;
    background: rgba(0, 0, 0, 0.15);
    border: 1px dashed rgba(255, 255, 255, 0.06);
  }
  .pl-empty-state--designs {
    padding: 14px 10px;
  }
  .pl-empty-icon {
    display: block;
    font-size: 1.5rem;
    margin-bottom: 6px;
    opacity: 0.5;
  }
  .pl-empty-text {
    font-size: 0.80rem;
    font-weight: 700;
    color: #3a5268;
    margin: 0 0 3px;
  }
  .pl-empty-sub {
    font-size: 0.72rem;
    color: #2c3e4e;
    margin: 0;
    line-height: 1.4;
  }
  .pl-empty-sub strong {
    color: #4a6882;
  }
</style>
