import { browser } from '$app/environment';

export type ProjectDesign = {
    id: string;
    name: string;
    createdAt: string;
    settings: Record<string, any>;
};

export type Project = {
    id: string;
    name: string;
    createdAt: string;
    designs: ProjectDesign[];
};

const projectsKey = 'qr_studio_projects';
const activeProjectKey = 'qr_studio_active_project';

function dateLabel() {
    return new Date().toLocaleDateString([], { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function createProjectStore() {
    let projects = $state<Project[]>([]);
    let activeProjectId = $state<string | null>(null);

    if (browser) {
        try {
            const stored = localStorage.getItem(projectsKey);
            if (stored) projects = JSON.parse(stored);
        } catch (e) {
            console.error('Failed to parse projects', e);
        }
        const storedActive = localStorage.getItem(activeProjectKey);
        if (storedActive && projects.find(p => p.id === storedActive)) {
            activeProjectId = storedActive;
        }
    }

    function persist() {
        if (!browser) return;
        localStorage.setItem(projectsKey, JSON.stringify(projects));
        if (activeProjectId) {
            localStorage.setItem(activeProjectKey, activeProjectId);
        } else {
            localStorage.removeItem(activeProjectKey);
        }
    }

    return {
        get projects() { return projects; },
        get activeProjectId() { return activeProjectId; },
        get activeProject() { return projects.find(p => p.id === activeProjectId) ?? null; },

        createProject(name: string) {
            const project: Project = {
                id: `proj_${Date.now()}`,
                name: (name.trim() || 'Untitled Project').slice(0, 48),
                createdAt: dateLabel(),
                designs: []
            };
            projects = [project, ...projects];
            activeProjectId = project.id;
            persist();
            return project;
        },

        setActiveProject(id: string | null) {
            activeProjectId = id;
            if (browser) {
                if (id) localStorage.setItem(activeProjectKey, id);
                else localStorage.removeItem(activeProjectKey);
            }
        },

        renameProject(id: string, name: string) {
            const index = projects.findIndex(p => p.id === id);
            if (index !== -1) {
                projects[index] = { ...projects[index], name: (name.trim() || 'Untitled Project').slice(0, 48) };
                persist();
            }
        },

        deleteProject(id: string) {
            projects = projects.filter(p => p.id !== id);
            if (activeProjectId === id) {
                activeProjectId = projects[0]?.id ?? null;
            }
            persist();
        },

        saveDesign(projectId: string, name: string, settings: Record<string, any>) {
            const index = projects.findIndex(p => p.id === projectId);
            if (index === -1) return null;
            const design: ProjectDesign = {
                id: `design_${Date.now()}`,
                name: (name.trim() || 'Untitled Design').slice(0, 48),
                createdAt: dateLabel(),
                settings
            };
            projects[index] = {
                ...projects[index],
                designs: [design, ...projects[index].designs]
            };
            persist();
            return design;
        },

        renameDesign(projectId: string, designId: string, name: string) {
            const pIdx = projects.findIndex(p => p.id === projectId);
            if (pIdx === -1) return;
            const dIdx = projects[pIdx].designs.findIndex(d => d.id === designId);
            if (dIdx === -1) return;
            const updated = [...projects[pIdx].designs];
            updated[dIdx] = { ...updated[dIdx], name: (name.trim() || 'Untitled Design').slice(0, 48) };
            projects[pIdx] = { ...projects[pIdx], designs: updated };
            persist();
        },

        duplicateDesign(projectId: string, designId: string) {
            const pIdx = projects.findIndex(p => p.id === projectId);
            if (pIdx === -1) return null;
            const original = projects[pIdx].designs.find(d => d.id === designId);
            if (!original) return null;
            const copy: ProjectDesign = {
                id: `design_${Date.now()}`,
                name: `${original.name} (copy)`.slice(0, 48),
                createdAt: dateLabel(),
                settings: { ...original.settings }
            };
            const dIdx = projects[pIdx].designs.findIndex(d => d.id === designId);
            const designs = [...projects[pIdx].designs];
            designs.splice(dIdx + 1, 0, copy);
            projects[pIdx] = { ...projects[pIdx], designs };
            persist();
            return copy;
        },

        deleteDesign(projectId: string, designId: string) {
            const index = projects.findIndex(p => p.id === projectId);
            if (index === -1) return;
            projects[index] = {
                ...projects[index],
                designs: projects[index].designs.filter(d => d.id !== designId)
            };
            persist();
        }
    };
}

export const projectStore = createProjectStore();
