import { browser } from '$app/environment';

export type ProjectDesign = {
    id: string;
    name: string;
    createdAt: string;
    updatedAt?: string;
    qrType?: string;
    payloadPreview?: string;
    qualityScore?: number;
    settings: Record<string, any>;
    designSnapshot?: Record<string, any>;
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

function payloadPreview(snapshot: Record<string, any>) {
    const raw = snapshot.qrData || snapshot.wifiSsid || snapshot.vCardFirst || snapshot.emailTo || snapshot.phoneNum || snapshot.dataType || '';
    return String(raw || 'QR design').slice(0, 80);
}

export function normalizeProjectDesign(value: Partial<ProjectDesign> & Record<string, any>): ProjectDesign {
    const snapshot = value.designSnapshot || value.settings || {};
    return {
        id: value.id || `design_${Date.now()}`,
        name: (value.name || 'Untitled Design').slice(0, 48),
        createdAt: value.createdAt || dateLabel(),
        updatedAt: value.updatedAt || value.createdAt || dateLabel(),
        qrType: value.qrType || snapshot.dataType || 'QR',
        payloadPreview: value.payloadPreview || payloadPreview(snapshot),
        qualityScore: value.qualityScore,
        settings: snapshot,
        designSnapshot: snapshot
    };
}

export function normalizeProject(value: Partial<Project> & Record<string, any>): Project {
    return {
        id: value.id || `proj_${Date.now()}`,
        name: (value.name || 'Untitled Project').slice(0, 48),
        createdAt: value.createdAt || dateLabel(),
        designs: Array.isArray(value.designs) ? value.designs.map(normalizeProjectDesign) : []
    };
}

function createProjectStore() {
    let initialProjects: Project[] = [];
    let initialActiveProjectId: string | null = null;

    if (browser) {
        try {
            const stored = localStorage.getItem(projectsKey);
            if (stored) initialProjects = JSON.parse(stored).map(normalizeProject);
        } catch (e) {
            console.error('Failed to parse projects', e);
        }
        const storedActive = localStorage.getItem(activeProjectKey);
        if (storedActive && initialProjects.find(p => p.id === storedActive)) {
            initialActiveProjectId = storedActive;
        }
    }

    let projects = $state<Project[]>(initialProjects);
    let activeProjectId = $state<string | null>(initialActiveProjectId);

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
            const snapshot = settings.designSnapshot && typeof settings.designSnapshot === 'object'
                ? settings.designSnapshot
                : settings;
            const design: ProjectDesign = normalizeProjectDesign({
                id: `design_${Date.now()}`,
                name: (name.trim() || 'Untitled Design').slice(0, 48),
                createdAt: dateLabel(),
                updatedAt: dateLabel(),
                qrType: snapshot.dataType || 'QR',
                payloadPreview: payloadPreview(snapshot),
                qualityScore: settings.qualityScore,
                settings: snapshot,
                designSnapshot: snapshot
            });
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
                updatedAt: dateLabel(),
                qrType: original.qrType,
                payloadPreview: original.payloadPreview,
                qualityScore: original.qualityScore,
                settings: { ...(original.designSnapshot || original.settings) },
                designSnapshot: { ...(original.designSnapshot || original.settings) }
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
