/// <reference types="vite/client" />

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { DesktopBuddy } from './components/CursorBuddy';
import './styles.css';

const cursorWindow = new URLSearchParams(window.location.search).has('cursor') && '__TAURI_INTERNALS__' in window;
document.documentElement.classList.toggle('is-cursor-mode', cursorWindow);
ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  cursorWindow ? <DesktopBuddy /> : <React.StrictMode><App /></React.StrictMode>,
);
