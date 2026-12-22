// Shared by the static pages and the two compiled loadout builder entry points.
(() => {
  const key = "hd2.language";
  const catalog = new URL("zh-CN.json", document.currentScript.src);
  const picker = document.getElementById("siteLanguage");
  let language = "en";
  try {
    if (localStorage.getItem(key) === "zh-CN") language = "zh-CN";
  } catch {
    // The English site still works when storage is restricted.
  }

  const requested = new URL(location.href).searchParams.get("lang");
  if (requested === "en" || requested === "zh-CN") language = requested;

  if (picker) {
    picker.value = language;
    picker.addEventListener("change", () => {
      const url = new URL(location.href);
      try {
        localStorage.setItem(key, picker.value);
        url.searchParams.delete("lang");
      } catch {
        url.searchParams.set("lang", picker.value);
      }
      location.replace(url);
    });
  }

  if (language !== "zh-CN") return;
  fetch(catalog)
    .then((response) => {
      if (!response.ok) throw new Error(response.statusText);
      return response.json();
    })
    .then(install)
    .catch((error) => console.warn("Could not load Simplified Chinese", error));

  function install({ messages, templates }) {
    const lookup = (key) => Object.hasOwn(messages, key) ? messages[key] : null;
    const formats = Object.entries(templates).map(([source, target]) => {
      const parts = source.split("@@").map((part) =>
        part.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&"),
      );
      return [new RegExp("^" + parts.join("(.{1,100}?)") + "$"), target];
    });

    function translate(text) {
      const source = text.trim().replace(/\s+/g, " ");
      if (!/[a-z]/i.test(source)) return text;
      let result = lookup(source);
      if (!result && source.length <= 256 && (!/[\u3400-\u9fff]/.test(source) || source.includes(", choose your "))) {
        for (const [pattern, target] of formats) {
          const match = pattern.exec(source);
          if (!match) continue;
          let i = 0;
          result = target.replace(/@@/g, () => {
            const value = match[++i];
            // Keep the party member's chosen name verbatim.
            if (i === 1 && source.includes(", choose your ")) return value;
            return lookup(value) || value;
          });
          break;
        }
      }
      return result ? text.replace(text.trim(), () => result) : text;
    }

    window.hd2Translate = translate;
    document.documentElement.lang = "zh-CN";
    const attributes = ["title", "alt", "aria-label", "placeholder"];
    const skip = [
      "script", "style", "textarea", "code", "pre", "svg", "[contenteditable]",
      "[translate=no]", ".party-turn-chip", ".party-loadout-card > h3",
      ".tierLabel", ".tierSubLabel", "#siteLanguage",
    ].join(",");

    function visit(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        const translated = translate(node.data);
        if (translated === node.data) return;
        // Without an explicit value, changing an option's label changes its value too.
        const parent = node.parentElement;
        if (parent?.matches("option:not([value])")) parent.value = parent.value;
        node.data = translated;
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE || node.matches(skip)) return;
      for (const name of attributes) {
        const value = node.getAttribute(name);
        if (!value) continue;
        const translated = translate(value);
        if (translated !== value) node.setAttribute(name, translated);
      }
      node.childNodes.forEach(visit);
    }

    visit(document.documentElement);
    new MutationObserver((records) => {
      for (const record of records) {
        const element = record.target.parentElement;
        if (element?.closest(skip)) continue;
        if (record.type === "childList") {
          if (!record.target.matches(skip)) record.addedNodes.forEach(visit);
        } else {
          visit(record.target);
        }
      }
    }).observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributeFilter: attributes,
    });
  }
})();
