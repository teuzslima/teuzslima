import './style.css';
import { initRapier } from './physics/Physics';
import { Game } from './core/Game';

async function main() {
  const app = document.getElementById('app')!;
  const aviso = document.createElement('div');
  aviso.className = 'carregando';
  aviso.textContent = 'Gelando a cerveja…';
  document.body.appendChild(aviso);
  try {
    await initRapier();
    await document.fonts?.ready;
    const game = new Game(app);
    await game.iniciar();
    // Acesso pelo console para depuração: window.game
    (window as unknown as { game: Game }).game = game;
  } catch (e) {
    console.error(e);
    aviso.textContent = 'Deu ruim ao abrir o bairro. Veja o console.';
    return;
  }
  aviso.remove();
}

void main();
