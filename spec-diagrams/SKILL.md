---
name: spec-diagrams
description: Draw the diagrams a requirement, design or plan document needs, from a small JSON or JS source kept beside the document - swimlane flow charts (who does what, in which order), a site map (which pages exist and how they are reached), UI flows (which screen a button leads to), and clickable wireframes - as SVG files that Markdown shows and draw.io can edit. Use when the user asks for 泳道圖, 流程圖, 網站架構圖, sitemap, 頁面流程圖, UI flow, user flow, 切版, wireframe, or to add or fix such a diagram in a document.
---

# Spec Diagrams

Draw a document's diagrams from data, so that changing a diagram means changing a few lines and
running one command, not redrawing it. The output is a plain SVG (it shows in Markdown, GitHub
and any browser) that also carries the diagram as draw.io XML, so anyone can open it in draw.io
and keep editing by hand.

| Diagram | Answers | Script |
|---|---|---|
| Swimlane | who does what, in what order, with which decisions | `diagram.py swimlane` |
| Site map | which pages exist and where each is reached from | `diagram.py sitemap` |
| UI flow | which screens a task passes through, and which button leads where | `diagram.py uiflow` |
| Wireframe | what each screen holds, clickable between screens and device sizes | `wireframe.py` |

The scripts need only Python 3 (no packages; run them with `python3` on macOS). `render.py` takes a PNG screenshot with the Chrome
or Edge already installed, so you can look at the result. The source formats are in
[references/formats.md](references/formats.md); working examples are in `examples/`.

## Where things go

- Put each source beside the document that shows the diagram, for example
  `<doc folder>/flows/src/<name>.json`, and write the output to
  `<doc folder>/flows/<name>.drawio.svg`. Commit both. A diagram whose source lives only in a
  temporary folder cannot be changed again without being redrawn from the picture.
- Wireframes: `<doc folder>/wireframes/screens.js` builds `<doc folder>/wireframes/index.html`.
- In the document, show each diagram with a short heading, one or two sentences on what it
  covers, and `![<title>](flows/<name>.drawio.svg)`. Explain the colours once, in the section's
  first paragraph.

## Commands

```sh
S=~/.claude/skills/spec-diagrams/scripts
python $S/diagram.py swimlane flows/src/order.json flows/order.drawio.svg
python $S/diagram.py uiflow   flows/src/ui-order.json flows/ui-order.drawio.svg
python $S/diagram.py sitemap  flows/src/sitemap.json flows/sitemap.drawio.svg
python $S/wireframe.py wireframes/screens.js wireframes/index.html --title "切版 wireframe：訂單"
python $S/render.py flows/order.drawio.svg <a temp folder>/order.png            # then Read the PNG
python $S/render.py wireframes/index.html <a temp folder>/orders.png --hash orders --size 1440x900
```

`diagram.py` exits 1 with the item that does not fit (a line too long, an edge that would cross a
node, a button that leads to an unknown card): fix the source and run it again. `--html
<file>` also writes a page that opens the diagram in draw.io's own viewer (it loads the viewer
from diagrams.net), to confirm it opens as an editable diagram.

## Workflow

1. Read what the diagram must show: the requirement, the design's roles and permissions, and any
   state machine of the objects involved. Write down the flows before drawing.
2. Write the source, one file per diagram, then run the script.
3. Render the PNG and look at it: crossing or crowded lines, a label hidden by a box, a lane that
   is nearly empty. Fix the source (rows, routes, line breaks), not the SVG.
4. Check the content (below), then put the diagram in the document.
5. When the user corrects a diagram, change the source, regenerate, and search the documents for
   text that describes the same flow; update that text too, and say which places you changed.

## What makes a diagram right

These come from a user's corrections of earlier diagrams. Check each before you show a diagram.

- **One flow per diagram.** Split when the steps happen at different times or frequencies (setting
  up master data once versus every order), or when one diagram needs a note to say which part
  applies when.
- **The whole flow, exceptions included.** Draw how the finished system works, not what one stage
  or release builds, and do not tag boxes with stages or progress; which stage builds what belongs
  in the plan's stage table.
- **Only things that exist in the target system.** No legacy artefacts (a paper card the system
  replaces), no people who are not there (a customer on the shop floor), no step that real practice
  would not do (changing a drawing in the middle of production).
- **Each lane does only what its role may do.** When one person sometimes does another role's
  work, they are given that role; do not put the other role's steps in their lane. Check every
  step against the design's roles and permissions.
- **A wait is a decision about what the person does next**, usually ending this task or moving to
  other work, not a box where they stand and wait for someone else.
- **It matches the design.** Every state change a swimlane implies must exist in the objects' state
  machines, with the same name; list any conflict to the user instead of quietly choosing one.
- **The user's own words.** Use the terms of the user's domain and documents, not translated
  software terms; a name that needs explaining needs a better name. A behaviour the diagram adds
  that nobody asked for (a saved draft, an automatic step) is a question for the user, not a
  drawing decision.
- **Readable at a glance.** Short lines (split rather than shrink), labels on every decision branch,
  and the end of each flow marked as `end` (green).

## Wireframes

A wireframe shows layout and content, not visual design: grey buttons, real field names, realistic
sample data that stays consistent from screen to screen (the same order number on its list and its
detail page). Give every button that leads somewhere a target, so the reviewer can click through a
task. Add the screens' rules (what a field allows, what happens on save) as notes under the screen.
When the project has UI rules (font sizes, spacing, touch targets), set the CSS variables at the top
of the template's `#frame` rule to match them.
