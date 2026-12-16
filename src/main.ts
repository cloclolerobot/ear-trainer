import './style.css';
import { Synth } from './audio/synth';
import { emptyStats, loadSettings, loadStats, recordAnswer, saveStats, type Settings } from './storage';
import { renderSession } from './ui/session';
import { renderSettings } from './ui/settings';
import { renderSummary } from './ui/summary';

const root = document.getElementById('app')!;
const synth = new Synth();

function showSettings() {
  renderSettings(root, loadSettings(), loadStats(), startSession, () => {
    saveStats(emptyStats());
    showSettings();
  });
}

function startSession(settings: Settings) {
  synth.unlock(); // we are inside the tap on "Commencer": allowed to start audio
  saveStats({ ...loadStats(), sessions: loadStats().sessions + 1 });
  renderSession(root, settings, synth, {
    onAnswer: (q, correct) => saveStats(recordAnswer(loadStats(), q.interval?.id ?? null, correct)),
    onEnd: (results) => renderSummary(root, results, () => startSession(settings), showSettings),
    onQuit: showSettings,
  });
  window.scrollTo(0, 0);
}

showSettings();

// Offline support and "add to home screen" (production build only).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
  });
}
