// ---------------------------------------------------------------- what is new
// After an update the Library says so once, in a small notice that stays until it is touched. The words are here in the
// plugin: nothing is fetched and nothing is sent. New people have the setup guide instead. The newest version stands first.

const NEWS = [["0.9.16", () => [
  [_t("Some PDFs could stop Obsidian"), _t("With certain PDFs in the vault, Obsidian stopped answering a while after it started. That is fixed. If a PDF ever stops Obsidian again, the Library leaves that one out from then on.")],
]], ["0.9.15", () => [
  [_t("Joel, Nahum and the Song of Songs"), _t("A Bible of your own may name its notes JOL, NAM and SNG. Those books were missing. They are known now, and so is a whole book in a note called 1SA or 2KI. You can type these short names and write them in your notes too.")],
]], ["0.9.14", () => [
  [_t("Commentaries open faster"), _t("Most commentaries open right at your verse now, the first time too. The Library has a list of where each one speaks of a verse, so it no longer searches the book first.")],
]], ["0.9.13", () => [
  ...(onTouch() ? [] : [[_t("PDF pages in the Library"), _t("Press \"PDF page\" over a PDF of your own. The printed page opens in the same tab. You can scroll, zoom and copy. Press it again for the words. The PDF opens the same way next time. For a tab of its own, look under the three dots.")]]),
  [_t("Headings in PDFs"), onTouch() ? _t("Some headings in PDFs are set in spread-out letters. They read as words now. The Library on your computer has to read the PDF again first.") : _t("Some headings in PDFs are set in spread-out letters. They read as words now and stand in the right order. Each PDF is read once more after this update.")],
  [_t("Commentaries open faster the second time"), _t("The Library remembers on this device where a commentary speaks of a verse. Signing out clears that.")],
  [_t("Short letters and the Song of Solomon"), _t("Commentaries on Obadiah, Philemon, 2 John, 3 John and Jude find the verse more often. Some on the Song of Solomon didn't open at a verse at all. They do now.")],
]], ["0.9.12", () => [
  [_t("Add your own Bible"), _t("Bibles have a window of their own now. Choose the file and the Bible opens here. It works with e-books that have no lock. It also works with Word files and plain text. Bibles from e-Sword or MySword or MyBible work too. You are told why if a file can't be used. Open the list of Bibles and choose \"Your own Bible\".")],
  [_t("Your Logos library"), _t("Some lists saved from Logos were taken for a Bible and no titles came in. That is fixed. CSV and XML both work now. Big libraries work too. Logos has its own button and steps in the setup guide.")],
  [_t("The right name for your own Bible"), _t("A Bible in your vault could get the name of another version. One verse in common was enough. More verses are compared now. Wrong names are corrected. You can also change the name in the settings.")],
  ...(onPhone() ? [] : [[_t("More than one commentary at once"), onTouch() ? _t("Press the small button with two columns on a commentary in the menu. It opens beside the one you have open. Both follow your Bible.") : _t("Point at a commentary in the menu at the left and press the small button with two columns. It opens beside the one you have open. Both follow your Bible.")]]),
  [_t("PDFs in two columns"), onTouch() ? _t("The words of a PDF set in two columns are now in the right order. The Library on your computer has to read it again first.") : _t("The words of a PDF set in two columns are now in the right order. Each PDF is read once more after this update.")],
  [_t("Your version number"), _t("It stands at the top of the plugin's settings now.")],
]], ["0.9.10", () => [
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
// At the top of the settings: which version this is. BRAT looks for a newer one once, about a minute after Obsidian starts.
function versionSetting(el, plugin) {
  const s = new Setting(el).setName(_t("Version {0}", plugin.manifest?.version || NEWS[0][0])).addButton((b) => b.setButtonText(_t("What's new")).onClick(() => News.open(plugin)));
  if (plugin.app.plugins?.enabledPlugins?.has("obsidian42-brat")) s.setDesc(_t("A new version arrives about a minute after you open Obsidian. Has it been open for days? Close it and open it again."));
}
EDITION.parts.push({
  setUp(plugin) { News.told = false; plugin.addCommand({ id: "news", name: _t("What's new"), callback: () => News.open(plugin) }); },
  settings() {},
});
Object.assign(module.exports.test, { News, NEWS, NewsModal, laterThan });
