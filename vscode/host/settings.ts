import { ConfigurationTarget, workspace } from 'vscode';

/** In vscode/manifest.json, which also has its default. */
export const MAP_SETTING = 'brainTornado.showMap';

export function isMapShown(): boolean {
  return workspace.getConfiguration().get(MAP_SETTING, true);
}

export async function showMap(isShown: boolean): Promise<void> {
  await workspace.getConfiguration().update(MAP_SETTING, isShown, ConfigurationTarget.Global);
}
