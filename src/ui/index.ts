// What surrounds the diagram and does not depend on where it is shown: in the application, or in
// another program.
import './ui.css';
export { connectActionButtons } from './action-buttons.ts';
export { attachArrowKeys, goToArea, type Area } from './arrow-keys.ts';
export { connectCommands, describeCommand, keysOf, type Command } from './commands.ts';
export { count, factsOf } from './document-facts.ts';
export { ExportMenu, type ExportedFile } from './export-menu.ts';
export { FindBar } from './find-bar.ts';
export { fillHelp } from './help-list.ts';
export { addIcons, setIcon } from './icons.ts';
export { NotesPanel, type NotesElements } from './notes-panel.ts';
export { describeProblems } from './problems.ts';
export { StatusBar } from './status-bar.ts';
