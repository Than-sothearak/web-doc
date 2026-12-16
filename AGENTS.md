# Webdoc Agent Guide

This file is the project handoff for agents maintaining Webdoc or adding task guides. Keep task content easy to find and keep the dashboard and guide renderer shared across tasks.

## Project map

| File | Purpose |
| --- | --- |
| `index.html` | Task dashboard shell. The task cards are generated from the task registry. |
| `task.html` | Shared task detail shell. Opens a guide by its `id` query parameter; the guide is hidden until task values are confirmed. |
| `styles.css` | Shared dashboard, task, and responsive styles. |
| `app.js` | Renders dashboard cards and reads each task's saved completion count. |
| `task.js` | Renders task steps, editable values, copy buttons, and checklist progress. Requires valid values to be confirmed before showing the guide, and asks for confirmation again after edits. |
| `tasks.js` | Task data, content block helpers, defaults, and the `window.WEBDOC_TASKS` registry. |

There is no build system or backend. Bootstrap and jQuery are loaded from CDNs. Preserve the static-page setup unless the user asks for a different deployment model.

## Source of truth for guides

All task content belongs in `tasks.js`. Each guide is a clearly named task object, such as `app2PrivateHttpsTask`, `coursecraftTask`, or `wordpressTask`. Add new objects alongside the existing tasks, then include each one in the final `window.WEBDOC_TASKS` array. Do not make a separate HTML page or renderer for each task.

Use a unique, stable, lowercase kebab-case `id`, for example `install-nginx-ubuntu`. The dashboard card links to `task.html?id=<id>`, and progress is stored under a key made from that ID. Never reuse an ID for a different task.

### Task index

Keep this index updated whenever a guide is added, renamed, or removed. Sort rows by task ID so an agent can scan or search a large catalog quickly.

| Task ID | Dashboard title | Data record | Editable input |
| --- | --- | --- | --- |
| `app2-private-https-nginx` | Deploy App2 with Private HTTPS using Nginx | `app2PrivateHttpsTask` in `tasks.js` | Application name; DNS zone; private server IP; LAN subnet; MongoDB database |
| `coursecraft-docker-ubuntu` | Deploy CourseCraft on Ubuntu with Docker | `coursecraftTask` in `tasks.js` | Project name; GitHub repository; Next.js project folder |
| `wordpress-docker-ubuntu` | Install WordPress with Docker on your Ubuntu | `wordpressTask` in `tasks.js` | Folder name |

Each task record uses this shape:

```js
const exampleTask = {
  id: "install-example-ubuntu",
  title: "Install Example on Ubuntu",
  steps: [
    {
      title: "Check the server",
      subtitle: "Confirm the prerequisites",
      blocks: [
        para("Explain what this step does."),
        command("Check versions", "Shell", code("example --version")),
        note("Include a relevant caution.")
      ]
    }
  ]
};
```

Add the dashboard and detail metadata to the record, following `wordpressTask`:

| Property | Purpose |
| --- | --- |
| `category` | Short dashboard label, such as `Ubuntu server`. |
| `icon` | Short dashboard card mark, for example `W` or `C`. |
| `description` | One-sentence dashboard and detail summary. |
| `detailTitle` | Optional detail-page title; supports `[[TOKEN]]` values while dashboard `title` remains the stable guide name. |
| `tags` | Short platform or tool labels. |
| `guideHeading` | Heading above the ordered steps. |
| `sourceNotice` | Task-specific assumptions or setup cautions. |
| `settingsHint` | Instructions for any editable task values. |
| `steps` | Ordered guide content; each step has `title`, optional `subtitle`, and `blocks`. |
| `defaults` | Initial values for this task's editable settings. |
| `variables` | Form field definitions and validation metadata. |
| `deriveTokens(settings)` | Optional function returning generated template tokens. |
| `generatedFields` | Rows shown in the generated-values table. |
| `fixedFields` | `[label, value]` rows shown as defaults that can stay the same. |

Tasks without editable values may use `defaults: {}` and `variables: []`; their step content should not depend on generated tokens.

Keep the shared confirmation gate intact: the settings form and generated-values preview appear first, and the step navigation and guide remain hidden until the user confirms valid values. Any later edit hides the guide until values are confirmed again. This applies to tasks with and without editable fields.

## Content blocks and template tokens

Use the helpers already defined at the top of `tasks.js`:

| Helper | Use |
| --- | --- |
| `para(text)` | Explanatory paragraph. |
| `command(label, language, code(...lines))` | Copyable command or configuration block. |
| `note(text, tone)` | Caution, success note, or important detail. Tones are `warning` (default), `success`, and `danger`. |
| `list(items)` / `list(items, true)` | Bulleted or ordered list. |
| `table(headers, rows)` | Information table. Pass the command column index as the third argument to add copy buttons to that column. |
| `diagram(text)` | Non-command monospace diagram. |
| `{ type: "references", title, items: [[label, url], ...] }` | External reference links. |

Use `code("line one", "line two")` for multiline snippets so copied indentation and line breaks stay predictable. Keep each copyable command/configuration block focused on one action or file.

Insert dynamic values with `[[UPPERCASE_TOKEN]]`, for example `[[PROJECT_PATH]]`. Tokens are substituted as text in detail titles, descriptions, step titles and subtitles, paragraphs, tables, diagrams, and code blocks. Do not use `{{...}}` for Webdoc tokens because Docker's Go templates use that syntax. Preserve shell and Compose variables such as `$USER` and `${MYSQL_DATABASE}` literally.

Do not build task content from untrusted HTML. The renderer inserts task values with text nodes so values are displayed as text and copied commands are not interpreted as markup.

## Editable values and generated settings

Define user-editable fields in `variables`. Each entry has:

```js
{
  key: "folderName",       // key in defaults/settings
  token: "FOLDER_NAME",    // token used in step content
  label: "Folder name",
  priority: "recommended", // shown as a Recommended or Optional badge
  validation: "folderName", // validator name in task.js
  maxLength: 54,            // optional input limit
  hint: "Help shown below the field.",
  help: "Validation error guidance."
}
```

Keep defaults separate from the field metadata. If a task needs a new `validation` type, add its validator in `task.js` and document any meaningful constraints here. Existing validators include `folderName`, `projectLabel`, `githubRepository`, `privateIpv4`, and `privateCidr`, along with domain and path validators. Values are held in page memory only; do not persist credentials or other secrets in local storage.

When a value determines other names, add those results in `deriveTokens(settings)`. List user-visible results under `generatedFields` with either `{ label, token }` or `{ label, value }`. Add unchanged options to `fixedFields` as `[label, value]` rows. Make every token used in step content available from a variable or `deriveTokens`.

For the WordPress example, the single `folderName` value drives the project path, Compose project, WordPress and MariaDB container names, named database volume, private Compose network, website URL, and Cloudflare service URL. A leading `wordpress-` is removed to form the site subdomain: `wordpress-portfolio` becomes `portfolio.sothearak.online`.

For the CourseCraft deployment guide, `projectName` is a human-readable label such as `CourseCraft`; `projectLabel` validation permits letters, numbers, spaces, underscores, and hyphens. Its derived slug (for example, `Course Craft` → `course-craft`) drives deployment paths and the hostname, while `[[PROJECT_NAME]]` updates guide text. `githubRepository` accepts a GitHub `owner/repository` path and updates the clone command. `nextProjectName` is a validated lowercase folder slug; it drives the Next.js checkout directory, Compose project identity, and generated MongoDB volume name. Preserve its default when using the attached deployment's existing database, because changing it selects a different volume unless that data is deliberately migrated or reused.

For the App2 private HTTPS guide, `appName` generates the hostname and Compose slug. `domainZone`, `serverIp`, `lanSubnet`, and `databaseName` update the DNS, private network, and MongoDB examples. The parent `/opt/coursecraft` paths, shared uploads, `mongo-shared` network, and `shared-mongo` alias refer to existing CourseCraft infrastructure and remain fixed. This guide uses Cloudflare DNS-01 only; do not add a Cloudflare Tunnel or public-ingress steps to it.

Passwords must be generated on the target server by the guide commands. The page may describe that generation, but must not generate or store the actual credentials.

## Adding a task

1. Add a named task record in `tasks.js`, preceded by a `// TASK: <task-id>` marker. Copy the overall structure from `wordpressTask`, not its WordPress-specific commands.
2. Give it a unique stable ID, complete dashboard metadata, ordered steps, and only the editable values that task needs.
3. Use `[[TOKEN]]` placeholders consistently across prose, configuration, commands, and generated-value rows.
4. Add the named record to `window.WEBDOC_TASKS` at the bottom of `tasks.js`. The dashboard and detail page discover it from that registry automatically.
5. Add the task to the Task index above. Keep the guide's order and safety notes with its task data. Never treat example commands as permission to run them against a real server.

No changes to `index.html`, `task.html`, or `app.js` should be needed for a normal new guide. Change `task.js` only when introducing shared rendering behavior or a new validation rule; change `styles.css` only for shared presentation needs.

## Growth and maintenance

The registry is intentionally data-driven so adding guides does not duplicate the interface. Keep one obvious named record per guide and use the task ID to find it. As the catalog grows toward dozens of long guides, split task records into a `tasks/` directory with one file per task and keep a small central registry. Preserve the same task schema and the shared dashboard/detail renderers during that refactor; do not let the registry become a second copy of each guide's content.

Progress is stored per task using its ID and numbered step positions. Keep step order stable after users begin checking items. If a released guide needs substantial reordering, insertion, or removal, update the progress-key/version handling in both `task.js` and `app.js` so old completion marks are not applied to different steps.

## Working conventions

- Keep content readable and task-specific; prefer a short explanation before each copyable block.
- Preserve warnings that protect existing apps, networks, databases, credentials, and user data.
- Keep dynamic values validated and visible in the generated-values preview before they appear in commands.
- Preserve responsive layout, keyboard focus, accessible labels, and copy-feedback behavior.
- Do not add per-task styles, duplicate task renderers, or a new dependency for a content-only guide.
