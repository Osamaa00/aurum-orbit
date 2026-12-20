import './ui/styles.css';
import { App } from './app/App';

const canvas = document.querySelector<HTMLCanvasElement>('#scene');
const ui = document.querySelector<HTMLElement>('#ui');
if (!canvas || !ui) throw new Error('App shell is missing #scene or #ui');

void new App(canvas, ui).start();
