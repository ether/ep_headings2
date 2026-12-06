'use strict';

const {template} = require('ep_plugin_helpers');
const {lineAttributeExport} = require('ep_plugin_helpers/attributes-server');

const tags = ['h1', 'h2', 'h3', 'h4', 'code'];
const normalize = (value) => (value === 'h5' || value === 'h6') ? 'h4' : value;

const headingsExport = lineAttributeExport({
  attr: 'heading',
  tags,
  normalize,
  exportStyles:
    'h1{font-size: 2.5em;}\n' +
    'h2{font-size: 1.8em;}\n' +
    'h3{font-size: 1.5em;}\n' +
    'h4{font-size: 1.2em;}\n' +
    'code{font-family: RobotoMono;}\n',
});

exports.eejsBlock_editbarMenuLeft = template('ep_headings2/templates/editbarButtons.ejs');
// ep_file_menu_toolbar: paragraph formatting group of the Format menu.
exports.eejsBlock_dd_format_block = template('ep_headings2/templates/fileMenu.ejs');
exports.stylesForExport = headingsExport.stylesForExport;

// The heading attribute value comes from the pad and can be any string; the
// helper turns it into a tag name. Check it against `tags` here as well, so
// export stays safe even with an ep_plugin_helpers older than 0.6.12, which
// did not enforce `tags`.
const lineHeading = (context) => {
  if (!context.attribLine) return null;
  const Changeset = require('ep_etherpad-lite/static/js/Changeset');
  const opIter = Changeset.opIterator(context.attribLine);
  if (!opIter.hasNext()) return null;
  return Changeset.opAttributeValue(opIter.next(), 'heading', context.apool) || null;
};

exports.getLineHTMLForExport = async (hookName, context) => {
  const heading = lineHeading(context);
  if (heading && !tags.includes(normalize(heading))) {
    // Not exported as a heading, but the line marker still has to go.
    if (context.text.indexOf('*') === 0) {
      const i = context.lineContent.indexOf('*');
      if (i !== -1) {
        context.lineContent = context.lineContent.slice(0, i) + context.lineContent.slice(i + 1);
      }
    }
    return;
  }
  return await headingsExport.getLineHTMLForExport(hookName, context);
};
