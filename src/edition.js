"use strict";
// What this plugin is: its name and the folders of a vault it reads.
const EDITION = {
  id: "christian-open-library",
  name: "Christian Open Library",
  shelf: _t("My notes"), mine: _t("my notes"), sermons: _t("Sermons on %"),
  everywhere: true, // every folder of the vault is searched, but for the ones left out in the settings
  vaultFirst: false, // the open library leads; notes in the vault follow
  keychain: "christian-open-library-reader", // where the sign-in is kept, in the computer's own keychain
  app: "client_01MB2BZGJ2VYXSRHRC42AKVJ7J", // this plugin's own number at the library's sign-in (WorkOS, Applications). Used only while the library says that it takes it
  plain: false, // copying as plain text is in the menu
  never: [],
  folders: [
    { id: "sermons", label: _t("Sermons and teaching"), short: _t("edition|Sermons"), folders: foldersIn([_t("edition|Sermons"), "Teaching"], ["Sermones", "Predicaciones", "Enseñanzas"]) },
    { id: "quotes", label: _t("edition|Quotes"), short: _t("edition|Quotes"), folders: foldersIn([_t("edition|Quotes"), _t("Library quotes")], ["Citas", "Citas de la biblioteca"]) },
    { id: "books", label: _t("edition|Books"), short: _t("edition|Books"), folders: foldersIn([_t("edition|Books"), "Commentary"], ["Libros", "Comentarios"]) },
    { id: "study", label: _t("Study notes"), short: _t("Study"), folders: foldersIn(["Bible Study", "Bible Study Notes"], ["Estudio bíblico", "Estudios bíblicos"]) },
    { id: "other", label: _t("Other notes"), short: _t("edition|Other"), folders: [""] }, // "" is a note in no folder
  ],
  packs: "https://github.com/Christian-open-library/obsidian-plugin/releases/download/bibles", // where Bibles are added from
  credits: _t("Berean Standard Bible: in the public domain, berean.bible. The other Bibles but the Nueva Biblia Viva are in the public domain; in the United Kingdom the rights in the King James Version belong to the Crown. The BSB, King James, American Standard and Spanish texts come from eBible.org, the others from CrossWire. Greek and Hebrew texts and lexicons by Tyndale House, Cambridge, and STEPBible.org (github.com/STEPBible/STEPBible-Data), CC BY 4.0, reformatted for this plugin. The links between the words of the Berean and Young's Bibles and the Greek and Hebrew from Clear Bible's Alignments (github.com/Clear-Bible/Alignments), CC BY 4.0, reworked for this plugin. Hebrew definitions from James Strong's dictionary (1890), as prepared by OpenScriptures (CC BY 4.0). Cross-references from openbible.info, CC BY. Spanish word meanings from the dictionaries of Biblical Greek and Hebrew © United Bible Societies (github.com/ubsicap/ubs-open-license), CC BY-SA 4.0, shortened and joined with the wording of the Reina-Valera of 1909 for this plugin, under the same license. Webster's Dictionary: Noah Webster, An American Dictionary of the English Language (1828), typed by Akai Tsurugi (github.com/akaitsurugi/webster1828), CC BY-SA 4.0, corrected and completed from the printed book for this plugin, under the same license."),
  meaning: false, // searching by meaning, through Miyo: off until someone who has it turns it on
  setup: true, // the setup guide opens by itself the first time
  parts: [],
};

