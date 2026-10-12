import { scadaIcons } from './scadaIcons';
export async function scadaIcon(name: string): Promise<string | undefined> {
  if (Object.prototype.hasOwnProperty.call(scadaIcons, name)) return (scadaIcons as any)[name];
  if (!/^mdi:[\w-]+$/.test(name)) return undefined;
  const data: any = (await import('@iconify/json/json/mdi.json')).default;
  const key = name.slice(4),
    icon = data.icons[key] || data.icons[data.aliases?.[key]?.parent];
  if (!icon) return undefined;
  const alias = data.aliases?.[key],
    width = icon.width || data.width || 24,
    height = icon.height || data.height || 24;
  let body = icon.body;
  if (alias?.hFlip) body = `<g transform="translate(${width} 0) scale(-1 1)">${body}</g>`;
  if (alias?.vFlip) body = `<g transform="translate(0 ${height}) scale(1 -1)">${body}</g>`;
  if (alias?.rotate) body = `<g transform="rotate(${alias.rotate * 90} ${width / 2} ${height / 2})">${body}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${body}</svg>`;
}
