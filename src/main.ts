import './ui/style.css';
import { Progress } from './game/progress';
import { App } from './ui/app';

const params = new URLSearchParams(location.search);
let storage: Storage | null = null;
try {
  storage = window.localStorage;
} catch {
  storage = null;
}
const progress = new Progress(storage, params.get('unlock') === 'all');
const lang = params.get('lang');
if (lang === 'tr' || lang === 'en') progress.lang = lang;

new App(document.getElementById('game') as HTMLCanvasElement, document.getElementById('ui') as HTMLElement, progress, params);
