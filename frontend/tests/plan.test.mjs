import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'

let server
let plan
let PlanView
let readProjectFile

before(async () => {
  server = await createServer({
    configFile: false,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  })
  plan = await server.ssrLoadModule('/src/lib/plan.ts')
  ;({ PlanView } = await server.ssrLoadModule('/src/components/PlanView.tsx'))
  ;({ readProjectFile } = await server.ssrLoadModule('/src/lib/projectFile.ts'))
})

after(async () => {
  await server?.close()
})

test('nested plan and Markdown retain descriptions, tasks, and sibling dependency order', () => {
  const makeNode = (id, parent_id, node_type, description = '') => ({
    id, parent_id, node_type, text: id, description, project_id: 'project', canvas_x: 0, canvas_y: 0,
  })
  const nodes = [
    makeNode('Goal', null, 'goal'),
    makeNode('Alpha', 'Goal', 'action', 'Action details'),
    makeNode('Zeta', 'Goal', 'action'),
    makeNode('Second', 'Alpha', 'action'),
    makeNode('Third', 'Second', 'action', 'Deep details'),
  ]
  const content = {
    projectName: 'Project', nodes, edges: [{ id: 'e', source: 'Zeta', target: 'Alpha' }],
    tasks: { Third: [{ id: 't', text: 'Finished task', is_completed: true }] },
    taskStyles: { Third: 'numbered' },
  }
  assert.deepEqual(nodes.map((node) => plan.actionLevel(node, nodes)), [0, 1, 1, 2, 3])
  const markdown = plan.planMarkdown(content)
  assert.ok(markdown.indexOf('Zeta') < markdown.indexOf('Alpha'))
  assert.match(markdown, /  - Alpha\n    Action details\n    - Second\n      - Third\n        Deep details\n        1\. ~~Finished task~~/)
  const html = renderToStaticMarkup(React.createElement(PlanView, {
    project: { name: 'Project' }, ...content, close: () => {},
  }))
  assert.ok(html.indexOf('Zeta') < html.indexOf('Alpha'))
  assert.match(html, /Deep details/)
  assert.match(html, /<ol><li class="completed">Finished task<\/li><\/ol>/)
})

test('old and unversioned JSON project files are rejected clearly', async () => {
  for (const value of [{ format_version: 1 }, {}]) {
    const file = new File([JSON.stringify(value)], 'old.json', { type: 'application/json' })
    await assert.rejects(readProjectFile(file), /Unsupported project format/)
  }
})
