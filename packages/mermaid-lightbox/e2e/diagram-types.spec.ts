import {
  addDiagrams,
  dialog,
  enhance,
  expect,
  expectCleanCopy,
  openHarness,
  test,
} from './helpers';

/**
 * One diagram of each type the library has a label for, with the label its Enlarge button
 * should get. This checks the label table against what Mermaid really puts in
 * `aria-roledescription`, and the ID renaming against each renderer's output.
 */
const DIAGRAMS: [label: string, source: string][] = [
  ['flowchart', 'flowchart TD\n  A[Start] --> B{Ok?}\n  B -->|yes| C[Done]\n  B -->|no| A'],
  ['sequence diagram', 'sequenceDiagram\n  Alice->>Bob: Hello\n  Bob-->>Alice: Hi'],
  ['class diagram', 'classDiagram\n  Animal <|-- Duck\n  class Animal {\n    +int age\n  }'],
  ['state diagram', 'stateDiagram-v2\n  [*] --> Idle\n  Idle --> Busy\n  Busy --> [*]'],
  ['entity-relationship diagram', 'erDiagram\n  CUSTOMER ||--o{ ORDER : places'],
  ['user journey', 'journey\n  title Day\n  section Work\n    Code: 5: Me'],
  ['Gantt chart', 'gantt\n  dateFormat YYYY-MM-DD\n  section A\n  Task :a1, 2026-01-01, 3d'],
  ['pie chart', 'pie\n  "a" : 1\n  "b" : 2'],
  [
    'quadrant chart',
    'quadrantChart\n  x-axis Low --> High\n  y-axis Low --> High\n  A: [0.3, 0.6]',
  ],
  [
    'requirement diagram',
    'requirementDiagram\n  requirement r1 {\n    id: 1\n    text: works\n  }',
  ],
  ['Git graph', 'gitGraph\n  commit\n  branch dev\n  commit\n  checkout main\n  merge dev'],
  [
    'C4 diagram',
    'C4Context\n  Person(user, "User")\n  System(site, "Site")\n  Rel(user, site, "Uses")',
  ],
  ['mindmap', 'mindmap\n  root((Site))\n    Blog\n    About'],
  ['timeline', 'timeline\n  title History\n  2024 : Start\n  2026 : Now'],
  ['Sankey diagram', 'sankey-beta\n\nA,B,10\nA,C,5'],
  ['XY chart', 'xychart-beta\n  x-axis [a, b, c]\n  y-axis 0 --> 10\n  bar [1, 5, 9]'],
  ['block diagram', 'block-beta\n  columns 2\n  a b'],
  ['packet diagram', 'packet-beta\n  0-15: "Source"\n  16-31: "Destination"'],
  ['Kanban board', 'kanban\n  Todo\n    [Write docs]\n  Done\n    [Ship]'],
  [
    'architecture diagram',
    'architecture-beta\n  service api(server)[API]\n  service db(database)[DB]\n  api:R -- L:db',
  ],
  ['radar chart', 'radar-beta\n  axis a, b, c\n  curve x{1, 2, 3}'],
  ['treemap', 'treemap-beta\n"Root"\n  "A": 10\n  "B": 20'],
  ['Venn diagram', 'venn-beta\n  set A\n  set B\n  union A,B'],
  ['Ishikawa diagram', 'ishikawa-beta\n  Problem\n    Cause A\n      Sub cause\n    Cause B'],
  ['Cynefin diagram', 'cynefin-beta\n  title T\n  complex\n    "A"\n  clear\n    "B"'],
  [
    'Wardley map',
    'wardley-beta\n  title T\n  component A [0.5, 0.5]\n  component B [0.3, 0.7]\n  A -> B',
  ],
];

test.beforeEach(async ({ page, mermaidMajor }) => {
  await openHarness(page, mermaidMajor);
  await enhance(page);
});

for (const [label, source] of DIAGRAMS) {
  test(`${source.split('\n')[0]}: labelled "${label}" and copied without clashing IDs`, async ({
    page,
  }) => {
    await addDiagrams(page, [source]);
    await expect(page.locator('pre.mermaid > svg')).toHaveCount(1);
    const button = page.locator('.mermaid-enlarge');
    await expect(button).toHaveAttribute('aria-label', `Enlarge ${label}`);
    await button.click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page)).toHaveAttribute('aria-label', `Enlarged ${label}`);
    await expectCleanCopy(page);
    // The copy draws the same shapes as the original.
    const counts = await page.evaluate(() =>
      ['pre.mermaid svg', '.mermaid-lightbox-inner svg'].map(
        (selector) => document.querySelector(selector)!.querySelectorAll('*').length,
      ),
    );
    expect(counts[1]).toBe(counts[0]);
  });
}

test('several diagrams on one page each open their own copy', async ({ page }) => {
  await addDiagrams(
    page,
    DIAGRAMS.slice(0, 4).map(([, source]) => source),
  );
  const buttons = page.locator('.mermaid-enlarge');
  await expect(buttons).toHaveCount(4);
  for (let i = 0; i < 4; i++) {
    await buttons.nth(i).click();
    await expect(dialog(page)).toHaveAttribute('aria-label', `Enlarged ${DIAGRAMS[i]![0]}`);
    await expectCleanCopy(page);
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
  }
});
