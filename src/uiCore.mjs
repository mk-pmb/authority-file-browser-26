// -*- coding: utf-8, tab-width: 2 -*-

import hooks from './hooks.mjs';
import uiDelegateEvent from './uiDelegateEvent.mjs';

const win = globalThis;
const { app, voc } = win;
const {
  jq,
  jq80,
  unicode,
} = win.lib;
const { mapValues } = win.lib.lodash;

const ignoreParam = Boolean; // just for signaling intent to linters.

function padIf(s, b, a) { return s && ((b || '') + s + (a || '')); }


const EX = {

  editorTextField(key, buttons) {
    return ['<p>', [
      '<label>', '=for=' + key + '-input',
      ':' + voc('field_name:' + key),
      '<input type="text" size="30">',
      '#' + key + '-input',
      ...(buttons || []),
    ]];
  },


  syncEditorFieldsWithBody(load) {
    // If load is truthy, load into editor.
    let anyNonEmpty = false;
    const clean = mapValues(app.editorBodyFieldsMap, function copy(ambKey, k) {
      ignoreParam(ambKey);
      const el = jq('#' + k + '-input')[0];
      if (!el) { console.error('No editor field for ' + k); }
      const s = app.sanitizeEditorFieldText(load ? load[k] : el.value);
      if (s) { anyNonEmpty = true; }
      if (load) { el.value = s; }
      return s;
    });
    if (load) {
      // console.debug('syncEditorFieldsWithBody: loaded:', clean);
      hooks.run('editorFieldsLoaded', 1, clean);
    }
    return anyNonEmpty && clean;
  },


};


EX.hooks = {

  init() {
    const form = jq80.skel(jq('body').html(''), '<form id="root" method=get>',
      '<section id="current-bodies-area" class="inbl">', [
        '<ul id="current-bodies-list">',
        '<p class="empty-list-hint">', ':' + voc('no_list_items'),
      ],
      '<section id="problems-area" class="inbl">', [
        '=data-n-problems=0',
        '<p class="title">', ':' + voc('problems_list_headline'),
        '<ul id="problems-list">',
      ],
      '<section id="editor">', [
        ...EX.editorTextField('title', [
          '=on-keyup=searchKeywordIfChangedSoon',
          '=on-keyup-escape=-',
          '=on-keyup-enter=searchKeyword',
          '<input type="button">', '=on-click=searchKeyword',
          '=value=' + unicode.leftPointingMagnifyingGlass,
        ]),
        ...EX.editorTextField('url'),
        '<input type="button">', '=on-click=saveBody',
        '=value=' + unicode.floppyDisk,
      ],
      '<section id="catalogs">',
      '<section id="search-results">',
    );
    form[0].action = 'invalid://nope/';
    form[0].onsubmit = () => false;
    uiDelegateEvent('click');
    uiDelegateEvent('keyup');
    hooks.run('uiCoreDomReady', 0);
  },


  enterIdleStandby() {
    jq('#current-bodies-list').html('');
    app.resetEditorFields();
    app.otherBodies = false;
    app.getAnno = false;
  },


  async startEditing() {
    EX.hooks.enterIdleStandby();
    const anno = await app.rpcAdapter.sendRequest('readEditorAnno');
    app.getAnno = () => anno;
    const flt = Object.entries(app.cfg.bodyFilter);
    app.otherBodies = [];
    [].concat(anno.body).forEach(function decide(annoModelBody) {
      if (!annoModelBody) { return; }
      const relevant = flt.every(([k, v]) => annoModelBody[k] === v);
      if (relevant) { return app.addAnnoModelBody(annoModelBody); }
      return app.otherBodies.push(annoModelBody);
    });
    hooks.run('editorReadyForEditing', 0);
  },



};

hooks.add(EX.hooks);



Object.assign(app, {

  editorBodyFieldsMap: {
    // editor's internal name -> anno model field
    title: 'dc:title',
    url: 'source',
  },


  sanitizeEditorFieldText(orig) {
    let s = String(orig || '');
    s = s.trim();
    return s;
  },


  setEditorFieldsFromBody(body) {
    return EX.syncEditorFieldsWithBody(body || true);
  },


  resetEditorFields() {
    app.setEditorFieldsFromBody(app.cfg.editorFieldDefaults);
  },


  getEditorFieldsAsBody() {
    return EX.syncEditorFieldsWithBody(false);
  },


  async saveAnno() {
    const allBodies = [...app.otherBodies];
    const lintTrace = padIf(app.cfg.lintProbPrefix || '', '', ': ');
    jq('#current-bodies-list > li').each(function each(idx, rawLi) {
      const annoModelBody = { ...app.cfg.bodyFilter };
      mapValues(app.editorBodyFieldsMap, function copy(ambKey, bodyKey) {
        annoModelBody[ambKey] = rawLi.bodyData[bodyKey];
      });
      let lintFail = rawLi.refs.problems[0].title.trim();
      lintFail = padIf(lintFail, lintTrace, '');
      annoModelBody['ubhd:lintfail'] = (lintFail || undefined);
      allBodies.push(annoModelBody);
    });
    await app.rpcAdapter.sendRequest('updateEditorAnno', { body: allBodies });
  },


  showTitleAsMsgBox(evt) {
    const { title } = evt.currentTarget;
    if (title) { window.alert(title); } // eslint-disable-line no-alert
  },




});



export default EX;
