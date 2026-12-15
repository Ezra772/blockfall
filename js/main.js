/**
 * main.js
 * Titik masuk utama (composition root) aplikasi Tetris ES6 Modules.
 * Merangkai seluruh dependensi (Core, Systems, UI) secara eksplisit dan menjalankan GameEngine.
 */

import { EventBus } from './core/EventBus.js';
import { GameEngine } from './core/GameEngine.js';
import { AudioSystem } from './systems/AudioSystem.js';
import { InputManager } from './systems/InputManager.js';
import { ReplaySystem } from './systems/ReplaySystem.js';
import { SaveSystem } from './systems/SaveSystem.js';
import { ScoreSystem } from './systems/ScoreSystem.js';
import { ThemeSystem } from './systems/ThemeSystem.js';
import { HUDController } from './ui/HUDController.js';
import { MenuController } from './ui/MenuController.js';
import { Renderer } from './ui/Renderer.js';
import { SettingsController } from './ui/SettingsController.js';
import { TouchController } from './ui/TouchController.js';

function bootstrap() {
  const eventBus = new EventBus();

  // Inisialisasi subsistem inti
  const saveSystem = new SaveSystem(eventBus);
  const themeSystem = new ThemeSystem(eventBus);
  const audioSystem = new AudioSystem(eventBus);
  const inputManager = new InputManager(eventBus);
  const scoreSystem = new ScoreSystem(eventBus);
  const replaySystem = new ReplaySystem(eventBus);

  // Pastikan saveSystem dimuat sebelum mengonfigurasi controller UI
  saveSystem.load();

  const boardCanvas = document.getElementById('board-canvas');
  const holdCanvas = document.getElementById('hold-canvas');
  const nextCanvas = document.getElementById('next-canvas');

  const renderer = new Renderer({
    boardCanvas,
    holdCanvas,
    nextCanvas,
    eventBus,
    themeSystem
  });

  const hudController = new HUDController(eventBus);
  const menuController = new MenuController({
    saveSystem,
    replaySystem,
    audioSystem
  });
  const settingsController = new SettingsController({
    saveSystem,
    themeSystem,
    inputManager,
    audioSystem
  });
  const touchController = new TouchController({
    inputManager,
    audioSystem,
    boardCanvas
  });

  const engine = new GameEngine({
    eventBus,
    saveSystem,
    themeSystem,
    audioSystem,
    inputManager,
    scoreSystem,
    replaySystem,
    renderer,
    hudController,
    menuController,
    settingsController,
    touchController
  });

  engine.boot();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
