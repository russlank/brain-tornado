import type { DocumentFiles } from './document-files.ts';
import { editingTools } from './editing-tools.ts';
import { readingTools } from './reading-tools.ts';
import type { Tool } from './tool.ts';

/** What an assistant can do. */
export function toolsFor(files: DocumentFiles): readonly Tool[] {
  return [...readingTools(files), ...editingTools(files)];
}
