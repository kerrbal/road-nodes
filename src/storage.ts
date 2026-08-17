import { GraphProject } from "./types";

const DATABASE = "road-nodes";
const STORE = "projects";
const AUTOSAVE_KEY = "autosave";
const EMERGENCY_KEY = "road-nodes-autosave-v1";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadAutosave(): Promise<GraphProject | null> {
  try {
    const database = await openDatabase();
    const project = await new Promise<GraphProject | undefined>((resolve, reject) => {
      const request = database.transaction(STORE, "readonly").objectStore(STORE).get(AUTOSAVE_KEY);
      request.onsuccess = () => resolve(request.result as GraphProject | undefined);
      request.onerror = () => reject(request.error);
    });
    database.close();
    if (project) return project;
  } catch {
    // Some privacy modes disable IndexedDB. The lightweight backup below still works.
  }

  try {
    const backup = localStorage.getItem(EMERGENCY_KEY);
    return backup ? JSON.parse(backup) as GraphProject : null;
  } catch {
    return null;
  }
}

export async function saveAutosave(project: GraphProject): Promise<void> {
  // Keep a synchronous, image-free recovery copy for abrupt tab/process exits.
  try {
    const lightweight = { ...project, background: undefined };
    localStorage.setItem(EMERGENCY_KEY, JSON.stringify(lightweight));
  } catch {
    // IndexedDB below can still persist the full project.
  }

  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const request = database.transaction(STORE, "readwrite").objectStore(STORE).put(project, AUTOSAVE_KEY);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
  database.close();
}
