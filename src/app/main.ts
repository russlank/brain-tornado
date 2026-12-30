import { SCHEMA_VERSION } from '../core/index.ts';
import './app.css';

const buildInfo = document.querySelector('#build-info');
if (buildInfo) {
  buildInfo.textContent = `Version ${__APP_VERSION__}, document schema ${SCHEMA_VERSION}`;
}
