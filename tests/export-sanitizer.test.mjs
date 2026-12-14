import assert from "node:assert/strict";
import test from "node:test";

import { escapeHtml, sanitizeCsvCell } from "../features/reports/export-sanitizer.ts";

test("escapeHtml neutralizes HTML and script injection payloads", () => {
  assert.equal(
    escapeHtml('<script>alert("xss")</script> & \'test\''),
    "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;test&#39;"
  );
  assert.equal(escapeHtml(null), "");
});

test("sanitizeCsvCell neutralizes spreadsheet formula injection and escapes quotes", () => {
  assert.equal(sanitizeCsvCell("=CMD|'/C calc'!A0"), `"'=CMD|'/C calc'!A0"`);
  assert.equal(sanitizeCsvCell("+SUM(A1:A2)"), `"'` + `+SUM(A1:A2)"`);
  assert.equal(sanitizeCsvCell("-1+1"), `"'` + `-1+1"`);
  assert.equal(sanitizeCsvCell("@HYPERLINK"), `"'@HYPERLINK"`);
  assert.equal(sanitizeCsvCell('Dinas "Pendidikan"'), '"Dinas ""Pendidikan"""');
});
