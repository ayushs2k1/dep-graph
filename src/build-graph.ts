// edges: producer -> consumer, labeled by the resource id passed.
// match consumers by required-input param name -> canonical resource;
// match producers heuristically on slug (output schemas only $ref into
// $defs that the api doesn't include, so we can't read output fields).

import { readFile, writeFile } from "fs/promises";

type Tool = {
  slug: string;
  name: string;
  description?: string;
  inputParameters?: { properties?: Record<string, any>; required?: string[] };
  toolkit?: { slug: string };
  isDeprecated?: boolean;
};

type Resource = {
  id: string;
  label: string;
  params: RegExp[];
  keywords: RegExp[];
  verbs?: RegExp[];
  exclude?: RegExp[];
};

const PRODUCER_VERBS =
  /(^|_)(LIST|SEARCH|GET|FETCH|FIND|CREATE|RETRIEVE|QUERY|ENUMERATE)(_|$)/;

const RESOURCES: Resource[] = [
  // ---------- Google ----------
  {
    id: "gmail.thread",
    label: "thread_id",
    params: [/^thread_id$/],
    keywords: [/THREAD/],
    verbs: [/LIST|SEARCH|FETCH|GET/],
  },
  {
    id: "gmail.message",
    label: "message_id",
    params: [/^message_id$/, /^messageId$/],
    keywords: [/MESSAGE|EMAIL/],
    verbs: [/LIST|SEARCH|FETCH|GET|SEND|REPLY|DRAFT/],
    exclude: [/CHAT|CHANNEL|SLACK|SPACE/],
  },
  {
    id: "gmail.draft",
    label: "draft_id",
    params: [/^draft_id$/],
    keywords: [/DRAFT/],
    verbs: [/LIST|CREATE|GET/],
  },
  {
    id: "gmail.label",
    label: "label_id",
    params: [/^label_id$/, /^label_ids$/],
    keywords: [/LABEL/],
    verbs: [/LIST|CREATE|GET/],
  },
  {
    id: "gmail.send_as",
    label: "send_as_email",
    params: [/^send_as_email$/],
    keywords: [/SEND_AS|SENDAS/],
    verbs: [/LIST|CREATE/],
  },
  {
    id: "calendar.calendar",
    label: "calendar_id",
    params: [/^calendar_?id$/],
    keywords: [/CALENDAR_LIST|LIST_CALENDARS|CALENDARLIST/],
  },
  {
    id: "calendar.event",
    label: "event_id",
    params: [/^event_id$/],
    keywords: [/EVENT/],
    verbs: [/LIST|SEARCH|CREATE|GET|QUICK_ADD/],
  },
  {
    id: "calendar.acl",
    label: "rule_id",
    params: [/^rule_id$/],
    keywords: [/ACL/],
    verbs: [/LIST|INSERT|GET/],
  },
  {
    id: "drive.file",
    label: "file_id",
    params: [/^file_?id$/],
    keywords: [/DRIVE|FILE/],
    verbs: [/LIST|SEARCH|FIND|UPLOAD|CREATE|COPY|GET/],
    exclude: [/COMMENT|REVISION|REPLY|PERMISSION|DELETE/],
  },
  {
    id: "drive.folder",
    label: "folder_id",
    params: [/^folder_?id$/, /^parent$/],
    keywords: [/FOLDER/],
    verbs: [/LIST|CREATE|FIND|SEARCH|GET/],
  },
  {
    id: "sheets.spreadsheet",
    label: "spreadsheet_id",
    params: [/^spreadsheet_?id$/],
    keywords: [/SPREADSHEET|SHEET/],
    verbs: [/CREATE|LIST|GET|FIND/],
    exclude: [/SHEETS_BATCH|VALUES|FORMULA|CELL|RANGE|UPDATE|DELETE|CLEAR|APPEND|FORMAT/],
  },
  {
    id: "sheets.sheet",
    label: "sheet_id",
    params: [/^sheet_?id$/],
    keywords: [/SPREADSHEET|SHEET/],
    verbs: [/GET|CREATE|ADD/],
  },
  {
    id: "docs.document",
    label: "document_id",
    params: [/^document_?id$/],
    keywords: [/DOC|DOCUMENT/],
    verbs: [/CREATE|GET|FIND|LIST/],
    exclude: [/UPDATE|BATCH_UPDATE|REPLACE|DELETE|INSERT/],
  },
  {
    id: "slides.presentation",
    label: "presentation_id",
    params: [/^presentation_?id$/],
    keywords: [/PRESENTATION|SLIDE/],
    verbs: [/CREATE|GET|FIND|LIST/],
  },
  {
    id: "tasks.tasklist",
    label: "tasklist_id",
    params: [/^tasklist_?id$/],
    keywords: [/TASKLIST|TASK_LIST/],
    verbs: [/LIST|CREATE|GET/],
  },
  {
    id: "tasks.task",
    label: "task_id",
    params: [/^task_id$/],
    keywords: [/TASK/],
    verbs: [/LIST|CREATE|GET/],
    exclude: [/TASKLIST/],
  },
  {
    id: "photos.album",
    label: "albumId",
    params: [/^album_?id$/],
    keywords: [/ALBUM/],
    verbs: [/LIST|CREATE|GET/],
  },
  {
    id: "meet.conference_record",
    label: "conference_record_id",
    params: [/^conference_record_id$/],
    keywords: [/CONFERENCE_RECORD|MEET/],
    verbs: [/LIST|GET/],
  },
  {
    id: "contacts.contact",
    label: "contact",
    params: [/^address$/, /^to$/, /^email$/, /^recipient$/, /^cc$/, /^bcc$/],
    keywords: [/CONTACT|PEOPLE/],
    verbs: [/LIST|SEARCH|GET/],
  },

  // ---------- GitHub ----------
  {
    id: "gh.repo_owner",
    label: "owner+repo",
    params: [/^owner$/, /^repo$/, /^repository_id$/],
    keywords: [/REPO|REPOSITORY/],
    verbs: [/LIST|SEARCH|GET/],
    exclude: [/INVITATION|COLLABORATOR|HOOK|SECRET|ENV|VAR|RULESET|CONTENT|ISSUE|PULL|COMMIT|TAG|RELEASE|BRANCH|DEPLOY|RUNNER|WORKFLOW/],
  },
  {
    id: "gh.org",
    label: "org",
    params: [/^org$/, /^organization$/],
    keywords: [/ORGANIZATION|ORGS|^GITHUB_LIST_ORGS/],
    verbs: [/LIST|SEARCH|GET/],
    exclude: [/MEMBER|HOOK|SECRET|VAR|RUNNER|TEAM|REPO|INVITATION|ROLE|BLOCK/],
  },
  {
    id: "gh.user",
    label: "username",
    params: [/^username$/, /^user$/],
    keywords: [/USER/],
    verbs: [/LIST|SEARCH|GET/],
    exclude: [/EMAIL|SOCIAL|SSH|GPG|KEY|FOLLOW|BLOCK|SECRET|VAR/],
  },
  {
    id: "gh.team",
    label: "team_slug",
    params: [/^team_slug$/, /^team_id$/],
    keywords: [/TEAM/],
    verbs: [/LIST|GET/],
    exclude: [/MEMBER|REPO|PROJECT|DISCUSSION|INVITATION/],
  },
  {
    id: "gh.branch",
    label: "branch",
    params: [/^branch$/, /^ref$/, /^head$/, /^base$/],
    keywords: [/BRANCH|REF/],
    verbs: [/LIST|GET/],
    exclude: [/PROTECTION|RESTRICTION|ENFORCE/],
  },
  {
    id: "gh.commit",
    label: "sha",
    params: [/^sha$/, /^commit_sha$/],
    keywords: [/COMMIT/],
    verbs: [/LIST|GET/],
    exclude: [/COMMENT|STATUS|CHECK/],
  },
  {
    id: "gh.issue",
    label: "issue_number",
    params: [/^issue_number$/],
    keywords: [/ISSUE/],
    verbs: [/LIST|SEARCH|CREATE|GET/],
    exclude: [/COMMENT|EVENT|TIMELINE|LOCK|LABEL|ASSIGNEE|SUB_ISSUE|TYPE/],
  },
  {
    id: "gh.pull",
    label: "pull_number",
    params: [/^pull_number$/],
    keywords: [/PULL/],
    verbs: [/LIST|SEARCH|CREATE|GET/],
    exclude: [/COMMENT|REVIEW|MERGE|FILE|COMMIT|REQUESTED_REVIEWER/],
  },
  {
    id: "gh.review",
    label: "review_id",
    params: [/^review_id$/],
    keywords: [/REVIEW/],
    verbs: [/LIST|CREATE|GET/],
    exclude: [/COMMENT|REQUEST/],
  },
  {
    id: "gh.comment",
    label: "comment_id",
    params: [/^comment_id$/, /^comment_number$/],
    keywords: [/COMMENT/],
    verbs: [/LIST|CREATE|GET/],
    exclude: [/REACTION/],
  },
  {
    id: "gh.gist",
    label: "gist_id",
    params: [/^gist_id$/],
    keywords: [/GIST/],
    verbs: [/LIST|CREATE|GET/],
    exclude: [/COMMENT|FORK|STAR|COMMIT/],
  },
  {
    id: "gh.workflow",
    label: "workflow_id",
    params: [/^workflow_id$/],
    keywords: [/WORKFLOW/],
    verbs: [/LIST|GET/],
    exclude: [/RUN|JOB|USAGE|DISPATCH|ENABLE|DISABLE/],
  },
  {
    id: "gh.workflow_run",
    label: "run_id",
    params: [/^run_id$/],
    keywords: [/WORKFLOW_RUN|RUN/],
    verbs: [/LIST|GET/],
    exclude: [/JOB|ARTIFACT|LOG|ATTEMPT|RERUN|CANCEL|APPROVE/],
  },
  {
    id: "gh.hook",
    label: "hook_id",
    params: [/^hook_id$/],
    keywords: [/HOOK|WEBHOOK/],
    verbs: [/LIST|CREATE|GET/],
    exclude: [/DELIVERY|CONFIG|PING|TEST/],
  },
  {
    id: "gh.runner",
    label: "runner_id",
    params: [/^runner_id$/],
    keywords: [/RUNNER/],
    verbs: [/LIST|CREATE|GET/],
    exclude: [/LABEL|TOKEN|GROUP|APP/],
  },
  {
    id: "gh.discussion",
    label: "discussion_number",
    params: [/^discussion_number$/],
    keywords: [/DISCUSSION/],
    verbs: [/LIST|CREATE|GET/],
    exclude: [/COMMENT|REACTION/],
  },
  {
    id: "gh.release",
    label: "release_id",
    params: [/^release_id$/],
    keywords: [/RELEASE/],
    verbs: [/LIST|CREATE|GET/],
    exclude: [/ASSET|REACTION/],
  },
  {
    id: "gh.deployment",
    label: "deployment_id",
    params: [/^deployment_id$/],
    keywords: [/DEPLOYMENT/],
    verbs: [/LIST|CREATE|GET/],
    exclude: [/STATUS|BRANCH|PROTECTION/],
  },
  {
    id: "gh.environment",
    label: "environment_name",
    params: [/^environment_name$/],
    keywords: [/ENVIRONMENT/],
    verbs: [/LIST|CREATE|GET/],
    exclude: [/SECRET|VARIABLE|DEPLOYMENT/],
  },
  {
    id: "gh.codespace",
    label: "codespace_name",
    params: [/^codespace_name$/],
    keywords: [/CODESPACE/],
    verbs: [/LIST|CREATE|GET/],
    exclude: [/SECRET|MACHINE|EXPORT|START|STOP|REPOSITORY/],
  },
  {
    id: "gh.project",
    label: "project_number",
    params: [/^project_number$/, /^project_id$/],
    keywords: [/PROJECT/],
    verbs: [/LIST|CREATE|GET/],
    exclude: [/COLUMN|CARD|ITEM|FIELD|COLLABORATOR/],
  },
  {
    id: "gh.column",
    label: "column_id",
    params: [/^column_id$/],
    keywords: [/COLUMN/],
    verbs: [/LIST|CREATE|GET/],
  },
  {
    id: "gh.package",
    label: "package_name",
    params: [/^package_name$/],
    keywords: [/PACKAGE/],
    verbs: [/LIST|GET/],
    exclude: [/VERSION|RESTORE|DELETE/],
  },
  {
    id: "gh.package_version",
    label: "package_version_id",
    params: [/^package_version_id$/],
    keywords: [/PACKAGE.*VERSION|VERSION/],
    verbs: [/LIST|GET/],
  },
  {
    id: "gh.secret",
    label: "secret_name",
    params: [/^secret_name$/],
    keywords: [/SECRET/],
    verbs: [/LIST|CREATE|GET/],
    exclude: [/PUBLIC_KEY|DELETE|REPOSITORY/],
  },
];

function snake(name: string): string {
  return name
    .replace(/([a-z])([A-Z])/g, "$1_$2")
    .replace(/[-\s]+/g, "_")
    .toLowerCase();
}

function paramMatchesResource(param: string, r: Resource): boolean {
  const s = snake(param);
  return r.params.some((re) => re.test(s));
}

function isProducerOf(slug: string, r: Resource): boolean {
  if (r.exclude?.some((re) => re.test(slug))) return false;
  if (!r.keywords.some((re) => re.test(slug))) return false;
  if (r.verbs && !r.verbs.some((re) => re.test(slug))) return false;
  if (!PRODUCER_VERBS.test(slug)) return false;
  return true;
}

async function main() {
  const tools: Tool[] = [
    ...JSON.parse(await readFile("googlesuper_tools.json", "utf-8")),
    ...JSON.parse(await readFile("github_tools.json", "utf-8")),
  ].filter((t: Tool) => !t.isDeprecated);

  const bySlug = new Map<string, Tool>(tools.map((t) => [t.slug, t]));

  // Resource -> producer tool slugs
  const producers = new Map<string, string[]>();
  for (const r of RESOURCES) {
    producers.set(
      r.id,
      tools.filter((t) => isProducerOf(t.slug, r)).map((t) => t.slug),
    );
  }

  // Build edges
  type Edge = { from: string; to: string; resource: string; label: string };
  const edges: Edge[] = [];
  const consumesByTool = new Map<string, Set<string>>();
  const producesByTool = new Map<string, Set<string>>();

  for (const [rid, slugs] of producers) {
    for (const s of slugs) {
      if (!producesByTool.has(s)) producesByTool.set(s, new Set());
      producesByTool.get(s)!.add(rid);
    }
  }

  for (const tool of tools) {
    const required = tool.inputParameters?.required ?? [];
    if (required.length === 0) continue;
    const matched = new Set<string>();
    for (const p of required) {
      for (const r of RESOURCES) {
        if (paramMatchesResource(p, r)) matched.add(r.id);
      }
    }
    if (matched.size === 0) continue;
    if (!consumesByTool.has(tool.slug))
      consumesByTool.set(tool.slug, new Set());
    for (const rid of matched) {
      consumesByTool.get(tool.slug)!.add(rid);
      const prodSlugs = producers.get(rid) ?? [];
      const r = RESOURCES.find((x) => x.id === rid)!;
      for (const ps of prodSlugs) {
        if (ps === tool.slug) continue; // skip self-loops
        edges.push({ from: ps, to: tool.slug, resource: rid, label: r.label });
      }
    }
  }

  // Build node set: any tool involved in at least one edge.
  const involved = new Set<string>();
  for (const e of edges) {
    involved.add(e.from);
    involved.add(e.to);
  }

  const nodes = [...involved].map((slug) => {
    const t = bySlug.get(slug)!;
    const produces = [...(producesByTool.get(slug) ?? [])];
    const consumes = [...(consumesByTool.get(slug) ?? [])];
    let kind: "producer" | "consumer" | "both" = "consumer";
    if (produces.length && consumes.length) kind = "both";
    else if (produces.length) kind = "producer";
    return {
      id: slug,
      label: slug,
      title: t.name,
      description: t.description ?? "",
      toolkit: t.toolkit?.slug ?? "",
      kind,
      produces,
      consumes,
    };
  });

  // Deduplicate edges (some pairs may have multiple resources)
  const edgeKey = (e: Edge) => `${e.from}->${e.to}|${e.resource}`;
  const seen = new Set<string>();
  const dedup: Edge[] = [];
  for (const e of edges) {
    const k = edgeKey(e);
    if (seen.has(k)) continue;
    seen.add(k);
    dedup.push(e);
  }

  const graph = {
    stats: {
      tools_total: tools.length,
      nodes: nodes.length,
      edges: dedup.length,
      resources: RESOURCES.length,
    },
    resources: RESOURCES.map((r) => ({
      id: r.id,
      label: r.label,
      producers: producers.get(r.id),
    })),
    nodes,
    edges: dedup,
  };

  await writeFile("graph.json", JSON.stringify(graph, null, 2));
  console.log(JSON.stringify(graph.stats, null, 2));
}

main();
