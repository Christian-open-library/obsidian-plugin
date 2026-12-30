"use strict";
// What this plugin is: its name and the folders of a vault it reads.
const EDITION = {
  id: "christian-open-library",
  name: "Christian Open Library",
  shelf: "My notes", mine: "my notes", sermons: "Sermons on %",
  everywhere: true, // every folder of the vault is searched, but for the ones left out in the settings
  vaultFirst: false, // the open library leads; notes in the vault follow
  keychain: "christian-open-library-reader", // where the sign-in is kept, in the computer's own keychain
  app: "client_01MB2BZGJ2VYXSRHRC42AKVJ7J", // this plugin's own number at the library's sign-in (WorkOS, Applications). Used only while the library says that it takes it
  plain: false, // copying as plain text is in the menu
  never: [],
  folders: [
    { id: "sermons", label: "Sermons and teaching", short: "Sermons", folders: ["Sermons", "Teaching"] },
    { id: "quotes", label: "Quotes", short: "Quotes", folders: ["Quotes", "Library quotes"] },
    { id: "books", label: "Books", short: "Books", folders: ["Books", "Commentary"] },
    { id: "study", label: "Study notes", short: "Study", folders: ["Bible Study", "Bible Study Notes"] },
    { id: "other", label: "Other notes", short: "Other", folders: [""] }, // "" is a note in no folder
  ],
  packs: "https://github.com/Christian-open-library/obsidian-plugin/releases/download/bibles", // where Bibles are added from
  credits: "Berean Standard Bible: in the public domain, berean.bible. The other Bibles are in the public domain; in the United Kingdom the rights in the King James Version belong to the Crown. The BSB, King James and American Standard texts come from eBible.org, the others from CrossWire. Greek and Hebrew texts and lexicons by Tyndale House, Cambridge, and STEPBible.org (github.com/STEPBible/STEPBible-Data), CC BY 4.0, reformatted for this plugin. The links between the words of the Berean and Young's Bibles and the Greek and Hebrew from Clear Bible's Alignments (github.com/Clear-Bible/Alignments), CC BY 4.0, reworked for this plugin. Hebrew definitions from James Strong's dictionary (1890), as prepared by OpenScriptures (CC BY 4.0). Cross-references from openbible.info, CC BY.",
  meaning: false, // searching by meaning, through Miyo: off until someone who has it turns it on
  setup: true, // the setup guide opens by itself the first time
  parts: [],
};

