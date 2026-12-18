import '@fontsource/dotgothic16/japanese-400.css';
import '@fontsource/dotgothic16/latin-400.css';
import './style.css';
import { mountTitle } from './ui/title';

const root = document.getElementById('app');
if (!root) throw new Error('#app が見つかりません');
mountTitle(root);
