// Tema: 'auto' sigue al dispositivo. index.html aplica el inicial antes de dibujar, para evitar el destello.
const CLAVE = 'alacena_tema';
const sistemaOscuro = window.matchMedia('(prefers-color-scheme: dark)');

export const temaElegido = () => localStorage.getItem(CLAVE) || 'auto';

function aplicar() {
  const tema = temaElegido();
  const oscuro = tema === 'oscuro' || (tema === 'auto' && sistemaOscuro.matches);
  document.documentElement.dataset.tema = oscuro ? 'oscuro' : 'claro';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', oscuro ? '#1D1F21' : '#7FC4B7');
}

export function elegirTema(tema) {
  localStorage.setItem(CLAVE, tema);
  aplicar();
}

export function iniciarTema() {
  aplicar();
  sistemaOscuro.addEventListener('change', aplicar);
}
