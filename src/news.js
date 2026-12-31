// ---------------------------------------------------------------- what is new
// After an update the Library says so once, in a small notice that stays until it is touched. The words are here in the
// plugin: nothing is fetched and nothing is sent. New people have the setup guide instead. The newest version stands first.

const NEWS = [["0.9.10", () => [
  [_t("Your own template for sermon notes"), _t("A sermon note can start from a note of yours, such as a worksheet. Choose it under \"Your own template for sermon notes\" in the settings.")],
  [_t("Your own folders for sermon notes"), _t("Choose where new sermon notes go. With more than one folder you are asked each time. Each book of the Bible can have a folder of its own.")],
]], ["0.9.9", () => [
  [_t("Webster's Dictionary of 1828"), _t("62,000 English words with the meanings they had then. Select a word and press the dictionary button. The first time you can add Webster's there ({0}). It is free and works without the internet.", megabytes(["dictionary"]))],
  [_t("Dictionaries of your own"), _t("A dictionary file such as webster1828.csv is now found wherever it is in your vault.")],
]], ["0.9.8", () => [
  [_t("Check boxes in your notes"), _t("When you tick a box in one of your notes here, it is now ticked in the note too.")],
  [_t("My highlights works both ways"), _t("Take a line out of the note \"My highlights\" and the highlight goes off the page. Change the color there and the page changes too. Undo brings it back.")],
  ...(onTouch() ? [] : [[_t("Drag into a note"), _t("Choose some words or verses and drag them into a note that is open beside the Library. They come with their source.")]]),
  [_t("A Bible as notes"), _t("You can put a free Bible in your vault with a note for each chapter, to link to and to search. It is under Bibles in the settings.")],
]], ["0.9.7", () => [
  [_t("Highlights in your own notes"), _t("When you highlight words in one of your notes, the highlight now goes into the note itself. You see it wherever you open the note. Bibles and library books keep their six colors.")],
]], ["0.9.6", () => [
  [_t("Edit your own notes"), onTouch() ? _t("Open one of your notes in the Library, press the three dots and choose Edit this note. It opens in Obsidian's own editor. The Library then shows what you changed.") : _t("Open one of your notes in the Library and press the pencil. It opens beside the page in Obsidian's own editor. The Library then shows what you changed.")],
]], ["0.9.5", () => [
  [_t("In Spanish"), _t("The Library's menus and pages can be in Spanish. If Obsidian is in Spanish, they are already. If not, choose it under \"Language / Idioma\" in the settings.")],
  [_t("A Bible in today's Spanish"), _t("The Nueva Biblia Viva of 2008 is easy to read. It is under Bibles in the settings, beside the Reina-Valera of 1909.")],
]], ["0.9.2", () => [
  [_t("Your own articles"), _t("Articles and essays in your vault are no longer listed as commentaries.")],
]], ["0.9.1", () => [
  [_t("A smaller menu"), _t("On a computer or an iPad the arrow beside the search box folds the menu down to its icons. You can also drag its edge to make it wider or smaller.")],
]], ["0.9.0", () => [
  [_t("Save for your sermon"), _t("{0} a verse and open the Sermon guide. Press Save beside anything you want to keep. It goes into your sermon note and says where it came from.", onTouch() ? _t("news|Hold") : _t("news|Right-click"))],
  [_t("Your sermon notes in Copilot"), _t("On a computer you can ask \"Add this to my Sunday sermon\" or \"What am I preaching next month?\" Turn on \"Copilot's sources open here\" in the settings. It goes by the date at the top of each sermon note.")],
  [_t("Dates on sermon notes"), _t("A new sermon note now has the date of the coming Sunday. You can change it.")],
  [_t("news|Spanish"), _t("The Reina-Valera of 1909 is under Bibles in the settings. You can also type a passage in Spanish, like Juan 3:16.")],
]]];
const laterThan = (a, b) => { const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };

class NewsModal extends (Modal || class {}) {
  onOpen() {
    const { contentEl } = this;
    contentEl.classList.add("lib-root", "lib-copy", "lib-own", "lib-news");
    contentEl.append(h("h2", { text: _t("What's new") }));
    for (const [version, what] of NEWS) contentEl.append(h("p.lib-own-p", { text: _t("Version {0}", version) }), ...what().map(([name, words]) => h("section", null, h("h3", { text: name }), h("p", { text: words }))));
  }
  onClose() { this.contentEl.replaceChildren(); }
}
const News = {
  // Kept with the settings, so one device tells it for all that share them.
  seen(plugin) { if (plugin.data.news === NEWS[0][0]) return; plugin.data.news = NEWS[0][0]; plugin.keep(); },
  open(plugin) { this.seen(plugin); new NewsModal(plugin.app).open(); },
  tell(plugin) {
    const d = plugin.data;
    if (this.told || d.fresh || plugin.bare || plugin.fresh || (EDITION.setup && d.setup !== "done") || !laterThan(NEWS[0][0], d.news || "0")) return;
    this.told = true;
    const words = document.createDocumentFragment(), read = h("button.lib-more.lib-open-page", { type: "button", text: _t("See what's new"), onclick: () => this.open(plugin) });
    words.append(_t("The Library was updated. "), read);
    const notice = new Notice(words, 0); plugin.register(() => notice.hide?.()); // the next version brings its own
    read.closest(".notice")?.addEventListener("click", () => this.seen(plugin)); // closed unread is an answer too
  },
};
EDITION.parts.push({
  setUp(plugin) { News.told = false; plugin.addCommand({ id: "news", name: _t("What's new"), callback: () => News.open(plugin) }); },
  settings(el, tab) { new Setting(el).setName(_t("What's new")).setDesc(_t("You have version {0}.", tab.plugin.manifest?.version || NEWS[0][0])).addButton((b) => b.setButtonText("Read").onClick(() => News.open(tab.plugin))); },
});
Object.assign(module.exports.test, { News, NEWS, NewsModal, laterThan });
