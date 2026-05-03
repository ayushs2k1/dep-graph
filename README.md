# tool dependency graph

a dependency graph for the composio `googlesuper` and `github` toolkits.

each tool is a node. an edge `A -> B` means tool `B` requires an id that tool
`A` can produce — e.g. `GOOGLESUPER_REPLY_TO_THREAD` needs a `thread_id`,
which `GOOGLESUPER_LIST_THREADS` returns. this is the kind of graph you'd
walk when an agent needs to figure out a precursor action before executing
the one the user actually asked for.

assignment brief is in [TASK.md](TASK.md).

## how it works

the composio raw-tool schema gives required input parameters per tool but
the output schemas only contain `$ref`s into a `$defs` block that isn't
shipped, so output fields can't be read directly. instead:

1. each required input parameter name is mapped to a canonical resource
   type via regex (e.g. `thread_id` → `gmail.thread`, `owner`+`repo` →
   `gh.repo_owner`, `pull_number` → `gh.pull`, ...). a tool listing one
   of those params in `required` is a **consumer** of that resource.
2. for each resource type, **producers** are picked by slug pattern —
   any tool whose slug contains the resource keyword and a producer verb
   (`LIST` / `SEARCH` / `GET` / `FETCH` / `FIND` / `CREATE` / ...).
   exclude patterns filter out the obvious false-positives (e.g. comment,
   reaction, hook variants of the parent resource).
3. for every (resource, consumer) pair, every producer of that resource
   gets an edge into the consumer.

44 resource types, 1246 non-deprecated tools, 1012 nodes in the connected
graph, ~44k edges.

## run it

```sh
COMPOSIO_API_KEY=your_key sh scaffold.sh        # writes .env
npm install
npx tsx src/fetch-tools.ts                      # writes *_tools.json
npx tsx src/build-graph.ts                      # writes graph.json
```

then open [graph.html](graph.html) in a browser. the data is inlined into
the html so it works from `file://` — no server needed. filter by toolkit,
by resource type, or by a substring of the slug. click a node to see what
it produces and consumes.

## files

- `src/fetch-tools.ts` — fetches raw tools for both toolkits via composio sdk
- `src/build-graph.ts` — resource map + producer/consumer matching → `graph.json`
- `graph.html` — standalone vis-network viewer with the graph data inlined
- `googlesuper_tools.json`, `github_tools.json` — raw tool dumps from composio
