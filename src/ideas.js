// ---------------------------------------------------------------- an idea, or something that isn't working
// The person writes it and sends it with their own mail program or their own GitHub account. The plugin sends nothing by
// itself, and shows every word that goes along.

const IDEAS_TO = "hello@christianopenlibrary.org", IDEAS_PAGE = "https://github.com/Christian-open-library/obsidian-plugin/issues/new?template=idea-or-problem.yml"; // the form is public/idea-or-problem.yml
const LINK_MOST = 1800; // letters some computers allow in a link that opens a mail program
function myVersions(plugin) {
  const { apiVersion } = require("obsidian"), on = onTouch() ? (Platform.isIosApp ? device() : "Android") : Platform?.isMacOS ? "Mac" : Platform?.isWin ? "Windows" : Platform?.isLinux ? "Linux" : "";
  return [`${EDITION.name} plugin ${plugin.manifest?.version || ""}`.trim(), apiVersion && `Obsidian ${apiVersion}`, on].filter(Boolean).join(", ");
}
class IdeasModal extends (Modal || class {}) {
  constructor(plugin) { super(plugin.app); this.plugin = plugin; }
  onOpen() {
    const { contentEl, plugin } = this, had = plugin.idea || { bug: false, text: "" };
    let bug = had.bug;
    const box = h("textarea", { rows: "7", maxlength: "5000", "aria-label": "Your message" }), said = h("p.lib-own-said", { role: "status" });
    const also = h("input", { type: "checkbox" }), versions = myVersions(plugin); also.checked = had.also !== false;
    const kinds = h("div.lib-copy-set"), chip = (text, on, x) => h("button.lib-chip", { type: "button", "aria-pressed": String(on), text, onclick: () => { bug = x; draw(); box.focus(); } });
    const title = () => { const line = box.value.trim().split("\n")[0]; return `Obsidian plugin ${bug ? "problem" : "idea"}: ${line.length > 70 ? `${line.slice(0, 67).replace(/\s+\S*$/, "")}…` : line}`; };
    const words = () => `${box.value.trim()}${also.checked ? `\n\n${versions}` : ""}`;
    const copy = async (t = words()) => { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } };
    const go = (text, run, main) => h(`button.lib-btn${main ? ".lib-main" : ""}`, { type: "button", text, onclick: run });
    const mail = go("Send by email", async () => {
      const link = (body) => `mailto:${IDEAS_TO}?subject=${encodeURIComponent(title())}&body=${encodeURIComponent(body)}`;
      const whole = link(words()), fits = whole.length <= LINK_MOST, copied = await copy();
      openBrowser(fits ? whole : link("(Paste your message here.)\n"));
      said.textContent = fits ? `Your mail program should open with the message in it. Press Send there. If nothing opens, write to ${IDEAS_TO}${copied ? ". The message is copied, so you can paste it" : ""}.` : copied ? "It's too long to hand over, so it's copied. Paste it into the email that opens, and press Send there." : `It's too long to hand over. Copy it into an email to ${IDEAS_TO}.`;
    }, true);
    const page = go("Post on GitHub", async () => {
      const link = `${IDEAS_PAGE}&title=${encodeURIComponent(title())}&message=${encodeURIComponent(words())}`, copied = await copy();
      openBrowser(link.length <= 6000 ? link : `${IDEAS_PAGE}&title=${encodeURIComponent(title())}`);
      said.textContent = `GitHub opens in your browser.${copied ? " If your message isn't there, paste it: it's copied." : ""} Nothing is posted until you press the button there.`;
    });
    const take = go("Copy", async () => { said.textContent = (await copy()) ? `Copied. You can send it to ${IDEAS_TO}.` : "This window can't copy. Select the words and copy them yourself."; });
    const draw = () => {
      kinds.replaceChildren(chip("An idea", !bug, false), chip("Something isn't working", bug, true));
      box.placeholder = bug ? "What did you do, and what happened?" : "What would make this better for you?";
      for (const b of [mail, page, take]) b.disabled = !box.value.trim();
      plugin.idea = { bug, text: box.value, also: also.checked };
    };
    box.value = had.text; box.addEventListener("input", () => { said.textContent = ""; draw(); }); also.addEventListener("change", draw);
    contentEl.classList.add("lib-root", "lib-copy", "lib-own", "lib-ideas");
    contentEl.append(h("h2", { text: "Send an idea or a problem" }), kinds, box,
      h("label.lib-own-only", null, also, h("span", { text: `Add this line: ${versions}` })),
      h("p.lib-own-p", { text: "Only what you see here is sent. Email comes to the people who run the library. Anyone can read what is on GitHub, and you need a free account there." }),
      said, h("div.lib-copy-acts", null, take, page, mail));
    draw(); setTimeout(() => box.focus());
  }
  onClose() { this.contentEl.replaceChildren(); }
}
EDITION.parts.push({
  setUp(plugin) { plugin.addCommand({ id: "send-idea", name: "Send an idea or a problem", callback: () => new IdeasModal(plugin).open() }); },
  async settings(el, tab) {
    new Setting(el).setName("Ideas and problems").setDesc("Tell us what would help, or what isn't working. You see the whole message before you send it.").addButton((b) => b.setButtonText("Write").onClick(() => new IdeasModal(tab.plugin).open()));
  },
});
