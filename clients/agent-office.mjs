// Tell the agent office what your agents are doing. Node 18+ or the browser.
//
//   import { Office } from './agent-office.mjs';
//   const office = new Office();
//   await office.run('Researcher', async a => {
//     await a.working('Searching for sources', 'web');
//     await a.thinking('Comparing results');
//   });
//
// If the office is not running, calls do nothing, so it is safe to leave in.
export class Office {
  constructor(url = globalThis.process?.env?.AGENT_OFFICE_URL || 'http://127.0.0.1:4141') { this.url = url.replace(/\/$/, ''); }

  async send(event) {
    try {
      const r = await fetch(this.url + '/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(event), signal: AbortSignal.timeout(500) });
      return r.ok;
    } catch { return false; }
  }

  agent(name, role) {
    const say = status => (task, tool) => this.send({ agent: name, role, status, task, tool });
    return { working: say('working'), thinking: say('thinking'), waiting: say('waiting'), error: say('error'), done: say('done'), idle: say('idle'), leave: say('gone') };
  }

  /** Runs fn, then marks the agent done, or in trouble if it throws. */
  async run(name, fn) {
    const a = this.agent(name);
    await a.thinking('Starting');
    try { const out = await fn(a); await a.done('Done'); return out; }
    catch (e) { await a.error(String(e?.message || e)); throw e; }
  }
}
