import { request } from 'playwright';
import { config } from './config.js';

const API = '7.1';
const AC_FIELD = 'Microsoft.VSTS.Common.AcceptanceCriteria';

// PAT auth for Azure DevOps REST API: Basic base64(":" + token)
function authHeader() {
  const token = Buffer.from(`:${config.ado.pat}`).toString('base64');
  return `Basic ${token}`;
}

export async function createAdoContext() {
  return request.newContext({
    // Trailing slash so relative paths resolve UNDER the org (e.g. /206243/Project-Mgmt/...)
    // instead of replacing it. Paths below must NOT start with "/".
    baseURL: `${config.ado.baseUrl}/`,
    // Corporate networks (Zscaler/proxy) re-sign TLS with a CA Node doesn't trust by default.
    // For a safer alternative, unset this and set NODE_EXTRA_CA_CERTS to your corporate CA bundle.
    ignoreHTTPSErrors: true,
    extraHTTPHeaders: {
      Authorization: authHeader(),
      Accept: 'application/json',
    },
  });
}

async function getJson(ctx, url, opts = {}) {
  const res = await ctx.get(url, opts);
  if (!res.ok()) {
    const body = await res.text();
    throw new Error(`ADO GET ${url} -> ${res.status()} ${res.statusText()}\n${body}`);
  }
  return res.json();
}

// Resolve "Sprint 01" to its full iteration path (e.g. "Project-Mgmt\Sprint 01"),
// searching nested iteration nodes so it works even if the sprint lives under a parent.
export async function resolveSprintPath(ctx) {
  const { project, sprint } = config.ado;
  const data = await getJson(
    ctx,
    `${encodeURIComponent(project)}/_apis/wit/classificationnodes/iterations?$depth=10&api-version=${API}`
  );

  const target = sprint.trim().toLowerCase();
  const found = findIterationNode(data, target);
  if (!found) {
    throw new Error(`Could not find sprint/iteration named "${sprint}" in project "${project}".`);
  }
  // node.path looks like "\Project-Mgmt\Iteration\Sprint 01"; WIQL wants "Project-Mgmt\Sprint 01"
  return found.path.replace(/^\\/, '').replace(/\\Iteration\\/, '\\');
}

function findIterationNode(node, targetNameLower) {
  if (!node) return null;
  if ((node.name || '').trim().toLowerCase() === targetNameLower) return node;
  for (const child of node.children || []) {
    const hit = findIterationNode(child, targetNameLower);
    if (hit) return hit;
  }
  return null;
}

// Fetch all User Stories in the sprint, then keep only those with empty Acceptance Criteria.
export async function fetchUserStoriesMissingAC(ctx, iterationPath) {
  const { project } = config.ado;

  const wiql = {
    query: `
      SELECT [System.Id]
      FROM WorkItems
      WHERE [System.TeamProject] = '${project.replace(/'/g, "''")}'
        AND [System.WorkItemType] = 'User Story'
        AND [System.IterationPath] = '${iterationPath.replace(/'/g, "''")}'
      ORDER BY [System.Id] ASC
    `.trim(),
  };

  const res = await ctx.post(`${encodeURIComponent(project)}/_apis/wit/wiql?api-version=${API}`, {
    data: wiql,
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok()) {
    throw new Error(`WIQL query failed: ${res.status()} ${await res.text()}`);
  }
  const ids = (await res.json()).workItems.map((w) => w.id);
  if (ids.length === 0) return [];

  // Batch-fetch fields (200 ids per call is the API limit).
  const stories = [];
  for (let i = 0; i < ids.length; i += 200) {
    const batch = ids.slice(i, i + 200);
    const detail = await ctx.post(`_apis/wit/workitemsbatch?api-version=${API}`, {
      data: {
        ids: batch,
        fields: ['System.Id', 'System.Title', 'System.AssignedTo', 'System.State', AC_FIELD],
      },
      headers: { 'Content-Type': 'application/json' },
    });
    if (!detail.ok()) {
      throw new Error(`Batch fetch failed: ${detail.status()} ${await detail.text()}`);
    }
    stories.push(...(await detail.json()).value);
  }

  // Acceptance Criteria is rich text (HTML). "Missing" = field absent or only markup/whitespace.
  return stories
    .filter((wi) => isEmptyHtml(wi.fields[AC_FIELD]))
    .map((wi) => ({
      id: wi.fields['System.Id'],
      title: wi.fields['System.Title'],
      state: wi.fields['System.State'] || '',
      assignedTo: wi.fields['System.AssignedTo']?.displayName || 'Unassigned',
      url: `${config.ado.baseUrl}/${encodeURIComponent(project)}/_workitems/edit/${wi.fields['System.Id']}`,
    }));
}

function isEmptyHtml(value) {
  if (value == null) return true;
  const stripped = String(value)
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .trim();
  return stripped.length === 0;
}
