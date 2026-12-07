# Standalone HTML snapshot

From a Backlog.md task repository, run:

```sh
backlog export html --output ./backlog-snapshot.html
```

The live browser also has **Export HTML** in its header. Clicking it downloads a fresh `backlog-snapshot.html` from the current local task files; it does not write to the repository. The command-line export lets you choose a destination and use `--force` to replace a previous file.

Open the generated file directly in a current Chromium browser, or place it in a shared drive for colleagues to open. The file runs the same React layout, sidebar, board, task list, and task form as the live browser. The offline JavaScript answers the UI's task reads and writes from embedded data. The live header's **Export HTML** control becomes **Save** and **Save As**. No Backlog.md server, Git installation, CDN, or internet connection is needed on the viewer's machine.

The export reads the **current local working copy**, including untracked files. It embeds non-archived tasks, drafts, active documents, decisions, milestones, the configured schema, and browser settings needed to display them. Archived records and tasks that exist only on other Git branches are excluded. Export again to publish changes from the main backlog; the file never updates itself from the repository.

The file includes the generation time, project name, task count, and snapshot format version. Version 2 includes only task fields and sections declared by the task schema, plus standard task metadata needed for display. Drafts use the same projection. Documents and decisions include their content and relative paths so their sidebar links work. It excludes absolute file paths, undeclared YAML fields, callback commands, Git settings, authentication configuration, and other repository files. It does not embed linked files or remote Markdown images. Mermaid source remains a code block in the snapshot. For very long dependency chains, the detail response limits the graph to nearby tasks to keep the modal responsive.

**Anyone with access to the HTML file can read its embedded task data.** Review the task content and sharing permissions before distributing it. The export is a publication artifact, not an access control boundary.

The snapshot runtime uses in-memory data and a strict Content Security Policy that blocks network connections and external assets. The task form, creation, status changes, drag-and-drop moves, archive, cleanup, drafts, milestone controls, and settings write to the embedded working data. Edits are **not** automatically saved. Original exported tasks remain embedded alongside proposed task values and edit times for a future importer. A saved copy never changes the main backlog; direct import is a later phase.

**Save** asks you to select a local HTML file on its first use. Select the snapshot you opened from a locally synced Teams/OneDrive folder to update that file; later saves in the same tab use the selected file. The browser must support direct file access and grant permission. If the selected file has changed since the page was opened or last saved, Save refuses to overwrite it; use **Save As** to preserve your edits. **Save As** asks for a new name and location, initially suggesting `backlog-reviewed.html`, and then makes that file the target of later saves. In browsers without direct file access, Save is unavailable and Save As downloads a new self-contained copy instead. You must put that downloaded copy in the shared folder yourself.

OneDrive syncs local file changes to the Teams library, but this HTML file does not merge simultaneous reviewers' edits or refresh itself when someone else saves. Reopen it to see the latest synced version. If several people need to edit at once, use separate reviewed copies and reconcile their changes before replacing the shared snapshot. SharePoint/OneDrive web links may download HTML instead of executing it; this workflow assumes the file is opened from the locally synced folder.

Automated tests generate synthetic 100, 500, and 1,000 task repositories and execute the embedded viewer in a DOM environment with a `file://` URL. The 100- and 500-task checks exercise the live layout, task links, list, form edit, and downloaded-copy round trip; the 1,000-task check verifies startup. They also check that no network request or WebSocket starts and that script-like task text cannot execute. The connected browser tool in this environment disallows direct `file://` navigation, so a real Chromium `file://` run was unavailable here. DOM tests cannot establish actual browser paint or click latency.
