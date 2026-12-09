import { mkdir, open, readFile, rm } from 'node:fs/promises';
import { dirname } from 'node:path';

export async function withFileLock(path, action) {
  const lockPath = `${path}.lock`; await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  let lock;
  try { lock = await open(lockPath, 'wx', 0o600); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const recoveryPath = `${lockPath}.recovery`; let recovery;
    try { recovery = await open(recoveryPath, 'wx', 0o600); } catch { throw new Error('Local state lock recovery is busy.'); }
    try {
      let owner; try { owner = JSON.parse(await readFile(lockPath, 'utf8')); } catch { throw new Error('Local state is busy or its lock needs inspection.'); }
      if (!Number.isInteger(owner.pid) || owner.pid <= 0) throw new Error('Invalid local state lock.');
      try { process.kill(owner.pid, 0); throw new Error('Local state is busy.'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
      await rm(lockPath); lock = await open(lockPath, 'wx', 0o600);
    } finally { await recovery.close(); await rm(recoveryPath, { force: true }); }
  }
  try { await lock.writeFile(JSON.stringify({ pid: process.pid })); return await action(); }
  finally { await lock.close(); await rm(lockPath, { force: true }); }
}
