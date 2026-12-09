// The public walkthrough reads a small, dated recording. It never calls a provider,
// runs a model, changes a review, or reads local workspace state.
export function validateRecording(value) {
  const invalid = () => { throw new Error('Invalid walkthrough recording.'); };
  if (value?.version !== 1 || value.workspace?.mode !== 'replay' || value.workspace.demo?.kind !== 'recorded' || value.workspace.demo.readOnly !== true
    || !value.investigations || typeof value.investigations !== 'object' || Array.isArray(value.investigations)) invalid();
  const cases = Object.entries(value.investigations);
  if (!cases.length || cases.length > 4 || value.workspace.investigations?.length !== cases.length || !Number.isFinite(Date.parse(value.workspace.demo.recordedAt))) invalid();
  const serialized = JSON.stringify(value);
  if (/CG-[A-Za-z0-9_-]{16,}|\/Users\/|"memoPath"\s*:|"payload"\s*:|"pages"\s*:\s*\[/.test(serialized) || value.workspace.csrfToken !== null) invalid();
  for (const [id, run] of cases) {
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id) || run.id !== id || run.mode !== 'replay' || run.originalMode !== 'live'
      || run.status !== 'completed' || !Number.isFinite(Date.parse(run.recordedAt)) || run.result?.memoUrl !== `/memos/${id}.md`
      || !Array.isArray(run.facts) || !Array.isArray(run.sources) || !Array.isArray(run.result.factIds)) invalid();
    const sourceIds = new Set(run.sources.map(s => s.id));
    if (run.facts.some(f => !Number.isFinite(f.value) || !f.refs?.length || f.refs.some(r => !sourceIds.has(r.sourceId)))
      || run.result.factIds.some(f => !run.facts.some(observation => observation.id === f))
      || !value.workspace.investigations.some(summary => summary.id === id && summary.mode === 'replay')) invalid();
  }
  if (value.workspace.demo.stories.some(story => !Object.hasOwn(value.investigations, story.id))) invalid();
  if (value.workspace.demo.videoUrl !== undefined && value.workspace.demo.videoUrl !== '/mintlens-demo.mp4') invalid();
  return value;
}

export function recordedRequest(recording, path, body) {
  if (body !== undefined) throw new Error('This recorded walkthrough is read-only. Run the local workspace to create or review a live case.');
  if (path === '/api/workspace') return structuredClone(recording.workspace);
  const match = /^\/api\/investigations\/([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/.exec(path);
  if (match && Object.hasOwn(recording.investigations, match[1])) return structuredClone(recording.investigations[match[1]]);
  throw new Error('This case is not included in the recorded walkthrough.');
}

export function createWorkspaceApi({ recorded = false, fetcher = fetch, getToken = () => null } = {}) {
  let recording;
  return async (path, body) => {
    if (recorded) {
      if (body !== undefined) return recordedRequest(null, path, body);
      // Cache only this explicit recording in memory. It is never presented as current.
      recording ??= fetcher('/recording.json').then(async response => {
        if (!response.ok) throw new Error('The recorded walkthrough could not load.');
        return validateRecording(await response.json());
      });
      let value;
      try { value = await recording; } catch (error) { recording = null; throw error; }
      return recordedRequest(value, path, body);
    }
    const response = await fetcher(path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MintLens-Token': getToken() }, body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'The local workspace did not respond.');
    return result;
  };
}
