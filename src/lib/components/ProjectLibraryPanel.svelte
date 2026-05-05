<script lang="ts">
  import { projectStore } from '$lib/projects/projectStore.svelte';

  export let onSave: () => Record<string, any>;
  export let onLoad: (settings: Record<string, any>) => boolean;
  export let onToast: (message: string, tone: 'success' | 'error' | 'info') => void;

  let newProjectName = '';
  let newDesignName = '';
  let showNewProjectInput = false;
  let editingProjectId: string | null = null;
  let editingProjectName = '';

  $: projects = projectStore.projects;
  $: activeProject = projectStore.activeProject;

  function handleCreateProject() {
    const name = newProjectName.trim();
    if (!name) {
      onToast('Enter a project name.', 'error');
      return;
    }
    projectStore.createProject(name);
    newProjectName = '';
    showNewProjectInput = false;
    onToast('Project created.', 'success');
  }

  function startRename(id: string, name: string) {
    editingProjectId = id;
    editingProjectName = name;
  }

  function commitRename(id: string) {
    const name = editingProjectName.trim();
    if (name) {
      projectStore.renameProject(id, name);
      onToast('Project renamed.', 'info');
    }
    editingProjectId = null;
    editingProjectName = '';
  }

  function handleDeleteProject(id: string) {
    projectStore.deleteProject(id);
    onToast('Project deleted.', 'info');
  }

  function handleSaveDesign() {
    const id = projectStore.activeProjectId;
    if (!id) {
      onToast('Select a project first.', 'error');
      return;
    }
    const settings = onSave();
    const name = newDesignName.trim() ||
      `Design ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    projectStore.saveDesign(id, name, settings);
    newDesignName = '';
    onToast('Design saved.', 'success');
  }

  function handleLoadDesign(settings: Record<string, any>) {
    const ok = onLoad(settings);
    if (ok) onToast('Design loaded.', 'info');
  }

  function handleDeleteDesign(projectId: string, designId: string) {
    projectStore.deleteDesign(projectId, designId);
    onToast('Design removed.', 'info');
  }
</script>

<fieldset class="panel section-card advanced-tool-card">
  <legend>Project Library</legend>

  <div class="field-head">
    <p class="sub-label">Projects</p>
    <button
      class="mini-action"
      type="button"
      on:click={() => (showNewProjectInput = !showNewProjectInput)}
    >
      {showNewProjectInput ? 'Cancel' : '+ New'}
    </button>
  </div>

  {#if showNewProjectInput}
    <div class="row split" style="gap: 6px; margin-bottom: 8px;">
      <input
        type="text"
        bind:value={newProjectName}
        placeholder="Project name"
        style="flex: 1; min-width: 0;"
        on:keydown={(e) => e.key === 'Enter' && handleCreateProject()}
      />
      <button class="mini-action" type="button" on:click={handleCreateProject}>Create</button>
    </div>
  {/if}

  {#if projects.length}
    <div class="compact-list" style="margin-bottom: 10px;">
      {#each projects as project (project.id)}
        <div class="compact-card">
          {#if editingProjectId === project.id}
            <input
              type="text"
              bind:value={editingProjectName}
              style="flex: 1; min-width: 0;"
              on:keydown={(e) => e.key === 'Enter' && commitRename(project.id)}
              on:blur={() => commitRename(project.id)}
            />
          {:else}
            <div style="flex: 1; min-width: 0;">
              <strong style="display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                {project.id === projectStore.activeProjectId ? '▶ ' : ''}{project.name}
              </strong>
              <span>
                {project.designs.length} design{project.designs.length !== 1 ? 's' : ''} · {project.createdAt}
              </span>
            </div>
            <div class="compact-actions">
              <button
                class="mini-action"
                type="button"
                on:click={() => projectStore.setActiveProject(project.id)}
              >Select</button>
              <button
                class="mini-action"
                type="button"
                on:click={() => startRename(project.id, project.name)}
              >Rename</button>
              <button
                class="mini-action danger-mini"
                type="button"
                on:click={() => handleDeleteProject(project.id)}
              >Delete</button>
            </div>
          {/if}
        </div>
      {/each}
    </div>
  {:else}
    <p class="empty-history" style="margin-bottom: 10px;">No projects yet. Create one above.</p>
  {/if}

  {#if activeProject}
    <div class="field-head">
      <p class="sub-label">Designs — {activeProject.name}</p>
      <button class="mini-action" type="button" on:click={handleSaveDesign}>Save Current</button>
    </div>
    <input
      type="text"
      bind:value={newDesignName}
      placeholder="Design name (optional)"
      style="margin-bottom: 8px;"
    />
    {#if activeProject.designs.length}
      <div class="compact-list">
        {#each activeProject.designs as design (design.id)}
          <div class="compact-card">
            <div>
              <strong>{design.name}</strong>
              <span>{design.createdAt}</span>
            </div>
            <div class="compact-actions">
              <button
                class="mini-action"
                type="button"
                on:click={() => handleLoadDesign(design.settings)}
              >Load</button>
              <button
                class="mini-action danger-mini"
                type="button"
                on:click={() => handleDeleteDesign(activeProject.id, design.id)}
              >Delete</button>
            </div>
          </div>
        {/each}
      </div>
    {:else}
      <p class="empty-history">No saved designs. Click "Save Current" to save the active QR design.</p>
    {/if}
  {/if}
</fieldset>
