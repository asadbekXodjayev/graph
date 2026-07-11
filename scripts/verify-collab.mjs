// Collaboration gateway verification: server-mediated Yjs sync, guest edit vs view scope
// (read-only enforcement), and cross-project token rejection at the WS upgrade.
import WebSocket from 'ws';
import * as Y from 'yjs';

const API = process.env.API_URL ?? 'http://localhost:4000';
const WS = API.replace('http', 'ws');
const uniq = Date.now().toString(36);
const results = [];
const check = (name, cond) => results.push({ name, pass: !!cond });
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const b64 = (u) => Buffer.from(u).toString('base64');
const unb64 = (s) => new Uint8Array(Buffer.from(s, 'base64'));

async function rest(method, path, { token, body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

class Client {
  constructor(project, token, label = '?') {
    this.label = label;
    this.doc = new Y.Doc();
    this.ws = new WebSocket(`${WS}/collab?project=${project}&token=${encodeURIComponent(token)}`);
    this.doc.on('update', (u, origin) => {
      if (origin !== this && this.ws.readyState === WebSocket.OPEN) {
        if (process.env.DEBUG) console.error(`[${this.label}] send update (${u.length}b)`);
        this.ws.send(JSON.stringify({ t: 'update', u: b64(u) }));
      }
    });
    this.ws.on('message', (d) => this.onMsg(JSON.parse(d.toString())));
  }
  onMsg(m) {
    if (process.env.DEBUG) console.error(`[${this.label}] recv ${m.t}`);
    if (m.t === 'sync1') {
      this.ws.send(JSON.stringify({ t: 'sync2', u: b64(Y.encodeStateAsUpdate(this.doc, unb64(m.sv))) }));
      this.ws.send(JSON.stringify({ t: 'sync1', sv: b64(Y.encodeStateVector(this.doc)) }));
    } else if (m.t === 'sync2' || m.t === 'update') {
      Y.applyUpdate(this.doc, unb64(m.u), this);
    }
  }
  open() {
    return new Promise((resolve, reject) => {
      this.ws.on('open', () => resolve(true));
      this.ws.on('error', (e) => reject(e));
      this.ws.on('unexpected-response', (_req, res) => reject(new Error('http ' + res.statusCode)));
    });
  }
  nodes() {
    return this.doc.getMap('nodes');
  }
  close() {
    this.ws.close();
  }
}

// 1) Owner + project + share links
const reg = await rest('POST', '/auth/register', { body: { email: `o_${uniq}@x.com`, password: 'password123' } });
const token = reg.body?.tokens?.accessToken;
const proj = await rest('POST', '/projects', { token, body: { title: 'Collab', pluginId: 'flowchart' } });
const projectId = proj.body?.id;
const editLink = await rest('POST', `/projects/${projectId}/share`, { token, body: { scope: 'edit' } });
const viewLink = await rest('POST', `/projects/${projectId}/share`, { token, body: { scope: 'view' } });
check('setup: project + edit + view links', !!projectId && !!editLink.body?.token && !!viewLink.body?.token);

// 2) Owner + edit guest connect and sync
const owner = new Client(projectId, token, 'owner');
const editGuest = new Client(projectId, editLink.body.token, 'edit');
await Promise.all([owner.open(), editGuest.open()]);
await delay(250);

// 3) Owner adds a node -> edit guest receives it
owner.nodes().set('n1', 'from-owner');
await delay(400);
check('edit guest receives owner update', editGuest.nodes().get('n1') === 'from-owner');

// 4) Edit guest adds a node -> owner receives it (bidirectional write)
editGuest.nodes().set('n2', 'from-edit-guest');
await delay(400);
check('owner receives edit-guest update', owner.nodes().get('n2') === 'from-edit-guest');

// 5) View guest connects, reads state, but its writes are dropped (read-only)
const viewGuest = new Client(projectId, viewLink.body.token, 'view');
await viewGuest.open();
await delay(300);
check('view guest reads existing state', viewGuest.nodes().get('n1') === 'from-owner');
viewGuest.nodes().set('n3', 'from-view-guest');
await delay(400);
check('view guest write is REJECTED (read-only)', owner.nodes().get('n3') === undefined);

// 6) Cross-project token rejection: a second project's edit token must not join project 1
const proj2 = await rest('POST', '/projects', { token, body: { title: 'Other', pluginId: 'flowchart' } });
const otherLink = await rest('POST', `/projects/${proj2.body.id}/share`, { token, body: { scope: 'edit' } });
let rejected = false;
try {
  const intruder = new Client(projectId, otherLink.body.token, 'intruder');
  await intruder.open();
  intruder.close();
} catch {
  rejected = true;
}
check('cross-project token rejected at WS upgrade', rejected);

owner.close();
editGuest.close();
viewGuest.close();

const passed = results.filter((r) => r.pass).length;
console.log(JSON.stringify({ pass: passed === results.length, passed, total: results.length, results }, null, 2));
process.exit(passed === results.length ? 0 : 1);
