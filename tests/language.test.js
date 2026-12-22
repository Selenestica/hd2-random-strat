const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { messages, templates } = require("../js/i18n/zh-CN.json");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("the catalog covers all equipment, warbonds and specialist names", () => {
  for (const file of fs.readdirSync(path.join(root, "js/constants"))) {
    if (!file.endsWith(".js")) continue;
    const script = read("js/constants/" + file);
    const name = script.match(/const\s+(\w+)\s*=/)[1];
    const rows = vm.runInNewContext(script + "\n" + name);
    for (const item of rows) {
      const label = item?.displayName;
      if (!label || ["Selenestica", "Septimus"].includes(label)) continue;
      assert.ok(messages[label], file + ": " + label);
    }
  }
});

test("all dynamic translations preserve the number of fields", () => {
  for (const [source, target] of Object.entries(templates)) {
    assert.equal(source.split("@@").length, target.split("@@").length, source);
  }
});

async function load(language) {
  const window = {};
  const requests = [];
  const element = { nodeType: 1, matches: () => false, getAttribute: () => null, childNodes: [] };
  const document = {
    currentScript: { src: "https://example.org/js/i18n/language.js" },
    getElementById: () => null,
    documentElement: element,
  };
  vm.runInNewContext(read("js/i18n/language.js"), {
    window, document, URL, location: { href: "https://example.org/" },
    localStorage: { getItem: () => language },
    Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 },
    MutationObserver: class { observe() {} },
    fetch: async (url) => {
      requests.push(url.href);
      return { ok: true, json: async () => ({ messages, templates }) };
    },
  });
  await new Promise(setImmediate);
  return { requests, translate: window.hd2Translate };
}

test("English is the default and does not load a catalog", async () => {
  const { requests, translate } = await load(null);
  assert.deepEqual(requests, []);
  assert.equal(translate, undefined);
});

test("Chinese translates objectives, equipment and prompts without changing player names", async () => {
  const { translate } = await load("zh-CN");
  assert.equal(translate("  Stone Burner "), "  石焚器 ");
  assert.equal(translate("Helldrivers"), "绝地司机");
  assert.equal(translate("Dune"), "沙漠军团士兵");
  assert.equal(translate("Die less than 8 times"), "死亡次数少于8次");
  assert.equal(translate("Apex, choose your primary"), "Apex，请选择你的主要武器");
  assert.equal(translate("队长, choose your primary"), "队长，请选择你的主要武器");
  assert.equal(translate("Unrecognized text"), "Unrecognized text");
});
