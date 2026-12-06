'use strict';

// Regression: the heading line attribute is user-controlled (any pad editor
// can set it to an arbitrary string through the socket) and was used
// verbatim as a tag name in exported HTML.

import {init, generateJWTToken} from 'ep_etherpad-lite/tests/backend/common';
import {randomString} from 'ep_etherpad-lite/static/js/pad_utils';

const padManager = require('ep_etherpad-lite/node/db/PadManager');
const Changeset = require('ep_etherpad-lite/static/js/Changeset');

let agent: any;

// Creates a pad whose first line carries heading=<value>. Like the editor,
// this inserts a `*` line marker carrying the attribute; export strips it.
const padWithHeading = async (value: string) => {
  const padID = `export_${randomString(8)}`;
  const pad = await padManager.getPad(padID, 'hello\n');
  const authorId = 'a.exportregression';
  const cs = Changeset.makeSplice(pad.text(), 0, 0, '*', [
    ['author', authorId], ['lmkr', '1'], ['insertorder', 'first'], ['heading', value],
  ], pad.pool);
  await pad.appendRevision(cs, authorId);
  return padID;
};

const getHTML = async (padID: string) => {
  const res = await agent.get(`/api/1/getHTML?padID=${padID}`)
      .set('Authorization', await generateJWTToken())
      .expect(200);
  return res.body.data.html as string;
};

describe('ep_headings2 - crafted heading attribute in HTML export', function () {
  before(async function () { agent = await init(); });

  it('still exports a valid heading', async function () {
    // Built through setHTML, the same path an import takes, so the line
    // text is exactly "hello" plus the heading line attribute.
    const padID = `export_${randomString(8)}`;
    await padManager.getPad(padID, '\n');
    const res = await agent.post('/api/1/setHTML')
        .set('Authorization', await generateJWTToken())
        .type('form')
        .send({padID, html: '<html><body><h2>hello</h2></body></html>'})
        .expect(200);
    if (res.body.code !== 0) throw new Error(`setHTML failed: ${JSON.stringify(res.body)}`);
    const html = await getHTML(padID);
    if (!/<h2 *>hello<\/h2>/.test(html)) throw new Error(`expected <h2>, got: ${html}`);
  });

  for (const payload of [
    'img src=x onerror=alert(1)',
    'script',
    'h1 onclick=alert(1)',
  ]) {
    it(`does not emit markup for heading=${JSON.stringify(payload)}`, async function () {
      const html = await getHTML(await padWithHeading(payload));
      if (html.includes('onerror') || html.includes('onclick') || /<script/i.test(html)) {
        throw new Error(`crafted heading leaked into export: ${html}`);
      }
      if (!html.includes('hello')) throw new Error(`line text missing: ${html}`);
      if (html.includes('*hello')) throw new Error(`line marker left in export: ${html}`);
    });
  }
});
