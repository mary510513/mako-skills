# Spec formats

Every file is UTF-8 JSON (the wireframe is JavaScript). Working examples are in `../examples/`.
A line that does not fit makes the script stop with exit 1 and name the item: split the text into
shorter lines rather than shrinking anything.

## Swimlane (`diagram.py swimlane`)

```json
{
  "id": "order-flow",
  "title": "接單到出貨",
  "lanes": ["業務", "系統", "倉管"],
  "nodes": {
    "A": {"lane": "業務", "row": 0, "text": ["建立訂單"]},
    "B": {"lane": "系統", "row": 1, "text": ["庫存夠嗎？"], "kind": "decision"},
    "E": {"lane": "倉管", "row": 3, "text": ["完成"], "kind": "end"}
  },
  "edges": [["A", "B"], ["B", "E", "夠", ""]]
}
```

- `lanes`: one column per role, left to right. `lane` is a lane name or its index.
- `row`: 0 at the top. Two nodes cannot share a lane and a row. Time runs downward, so an edge
  normally goes to a later row.
- `text`: lines of up to about 12 CJK characters (7 in a decision).
- `kind`: `box` (default), `decision` (diamond), `end` (green, the end of this flow), `other`
  (dashed grey, a step outside this flow).
- `edges`: `[from, to, label, route]`; label and route are optional. Without a route the edge
  goes straight down, straight across, or across then down. Routes for the cases that need one:
  `L` / `R` (leave from the left / right side and come back on the same side, for a branch that
  skips rows), `RB` (out the right side, into the target's top), `U` / `UB` (back up to an
  earlier row, for a loop), `V` (down first, then across). When an edge would cross a node, the
  error says which route to try or which node to move.

## Site map (`diagram.py sitemap`)

```json
{
  "title": "網站架構圖",
  "root": {"title": "登入", "note": "/login"},
  "entries": [
    {"title": "後台", "note": "員工帳號", "columns": [
      {"group": "訂單", "pages": [{"title": "訂單清單", "path": "/admin/orders"}, {"title": "單張訂單", "path": "/admin/orders/{id}", "child": true}]}
    ]}
  ]
}
```

- `root`: the one box at the top (often the login page). `entries`: the boxes under it, such as
  each interface. Each entry has one or more columns; an entry with several columns is centred
  over them.
- `group` (optional): a menu group heading for that column.
- `pages`: top to bottom. `child: true` hangs a page under the page above it. A column must start
  with a page that is not a child. Titles up to about 11 CJK characters.

## UI flow (`diagram.py uiflow`)

```json
{
  "title": "新增訂單",
  "columns": [
    [{"id": "L", "kind": "page", "title": "訂單清單", "sub": "選單：訂單", "lines": ["單號、客戶、數量"], "actions": [{"label": "新增訂單", "to": "N"}]}],
    [{"id": "N", "kind": "page", "title": "新增訂單", "actions": [{"label": "儲存", "to": ["OK", "ERR"]}, {"label": "取消", "note": "回訂單清單"}]}],
    [{"id": "OK", "kind": "result", "title": "已儲存"}, 40,
     {"id": "ERR", "kind": "dialog", "title": "欄位有錯", "sub": "存檔失敗時", "warn": true}]
  ]
}
```

- One card per screen. `kind`: `page` (dark blue), `dialog` (orange: a dialog or message),
  `result` (green: where the task ends).
- `sub` (optional): a strip under the title, such as where the page is in the menu or when the
  card appears; `warn: true` colours it amber.
- `lines`: what the screen shows, up to about 17 CJK characters each.
- `actions`: the buttons. `to` is a card id, a list of ids (one button, several outcomes), or
  left out. `note` is a small line under the button: `回訂單清單` prints in green with an arrow,
  for a place not drawn here; a note starting with `?` prints in amber without the `?`, for a
  condition.
- A button may lead only to a card in its own column or the next one, and the last column has
  no buttons with a `to`. A number between cards pushes the next card down by that many pixels,
  to line it up with the button that leads to it.

## Wireframe (`wireframe.py`)

The screens file is plain JavaScript that calls the helpers in `assets/wireframe-template.html`.

```js
const APP = { name: '範例系統', org: '〈公司名稱〉', user: '王小明',
  nav: [['訂單', [['訂單清單', 'orders'], ['出貨', 'ship']]]],
  account: [['登出', 'login']], top: [['通知', 'notify']] };
// const SIZES = { pc: [1440, 900, '電腦'], tablet: [1024, 768, '平板'], phone: [390, 844, '手機'] };  // optional
H('訂單');                                                    // a heading in the list on the left
S('orders', '訂單清單', 'pc', A('orders', '訂單', B('新增訂單', 'order-new', 'p'),
  T(['單號', '>數量'], [['SO-001', '120', { go: 'order-new' }]])), ['點一列進訂單。']);
```

| Helper | Draws |
|---|---|
| `S(id, name, device, html, notes = [], indent = false)` | one screen: its id (the URL hash), its name in the list, its device size key, the HTML, notes shown under it |
| `H(name)` | a heading in the screen list |
| `A(nav, title, actions, body, { foot, dlg })` | the admin shell from `APP`, with `nav` highlighted |
| `B(text, go, cls)` | a button; `go` is the screen it opens; `cls` `p` primary, `s` small, `off` disabled |
| `F(label, value, kind, hint, cls)` | a field; `kind` `sel` dropdown, `ro` read only, `ph` placeholder; `*` after the label marks it required |
| `C(text, on, small)` | a checkbox |
| `T(columns, rows)` | a table; a column name starting with `>` is right-aligned; a string row is a group row; `{ go }` after the cells makes the row a link |
| `D(title, body, foot, wide)` | a dialog over the screen |
| `chip(text, cls)` | a status chip; `cls` `w` amber, `g` green, `r` red |
| `act(...buttons)`, `filter(placeholder, ...[label, value])` | a right-aligned button row; a search bar with dropdowns |

Layout classes: `panel`, `row`, `sp` (spacer), `g2` `g3` `g4` (grids that collapse on a phone),
`tabs`, `msg` (notice), `draw` (an image placeholder), `cap` `com` `sec` (small and secondary
text). Any other HTML works too. The font sizes and spacing are CSS variables at the top of the
`#frame` rule in the template; match them to the project's UI rules when it has them.
