// Degradado compartido a partir del color guardado de cada cuenta.
export function fondoTarjeta(color) {
  const hex = /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#6d28d9';
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const tono = factor => '#' + rgb.map(v => Math.round(v * factor).toString(16).padStart(2, '0')).join('');
  return `linear-gradient(135deg, ${tono(0.38)}, ${tono(0.65)})`;
}
