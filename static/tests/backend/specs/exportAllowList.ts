'use strict';

// Regression: the heading line attribute is user-controlled (any pad editor
// can set it to an arbitrary string through the socket) and was used
// verbatim as a tag name in exported HTML.

import {init, generateJWTToken} from 'ep_etherpad-lite/tests/backend/common';
import {randomString} from 'ep_etherpad-lite/static/js/pad_utils';

const padManager = require('ep_etherpad-lite/node/db/PadManager');
const Changeset = require('ep_etherpad-lite/static/js/Changeset');

let agent: any;

const setHTML = async (padID: string, html: string) => {
  const res = await agent.post('/api/1/setHTML')
      .set('Authorization', await generateJWTToken())
      .type('form')
      .send({padID, html})
      .expect(200);
  if (res.body.code !== 0) throw new Error(`setHTML failed: ${JSON.stringify(res.body)}`);
};

// Creates a pad whose only line is "hello" with heading=<value>.
//
// The pad is first imported as <h2>hello</h2>, so the line is stored the way
// the editor stores it: a "*" line-marker character that carries the line
// attributes, followed by the visible text. Export never shows that marker.
// For any other value, that existing marker is replaced by one carrying the
// crafted heading value, so the line text itself is not changed.
const padWithHeading = async (value: string) => {
  const padID = `export_${randomString(8)}`;
  await padManager.getPad(padID, '\n');
  await setHTML(padID, '<html><body><h2>hello</h2></body></html>');
  const pad = await padManager.getPad(padID);
  if (!pad.text().startsWith('*hello\n')) throw new Error(`unexpected pad text: ${pad.text()}`);
  if (value !== 'h2') {
    const authorId = 'a.exportregression';
    const cs = Changeset.makeSplice(pad.text(), 0, 1, '*', [
      ['author', authorId], ['lmkr', '1'], ['insertorder', 'first'], ['heading', value],
    ], pad.pool);
    await pad.appendRevision(cs, authorId);
    if (!pad.text().startsWith('*hello\n')) throw new Error(`unexpected pad text: ${pad.text()}`);
  }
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

  it('still exports a valid heading without the line marker', async function () {
    const html = await getHTML(await padWithHeading('h2'));
    if (!/<h2 *>hello<\/h2>/.test(html)) throw new Error(`expected <h2>hello</h2>, got: ${html}`);
    if (html.includes('*hello')) throw new Error(`line marker left in export: ${html}`);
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
