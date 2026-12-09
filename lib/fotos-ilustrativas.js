// Generic climbing-gym photos from Wikimedia Commons, all under free licences (CC0, CC BY or
// CC BY-SA). Chosen by hand: walls and holds, no recognisable faces, no gym logos. None of them
// shows a gym of the directory, so every one is shown labelled "Foto ilustrativa".
// scripts/fotos-ilustrativas.mjs gives them out in this order: demo gyms first, then by id.

export const FOTOS_ILUSTRATIVAS = [
  'File:Gorliz sports center climbing gym.jpg',
  'File:Indoor climbing at the UBC Student Union Building.jpg',
  'File:Boulderwand im DAV Kletterzentrum Bad Tölz 2026-02-14.jpg',
  'File:SZ 深圳 Shenzhen 福田 Futian 會展中心城 Link Central Walk Mall shop 攀石牆 rock climbing wall club June 2025 R12S 03.jpg',
  'File:UGA Bouldering Wall.jpg',
  'File:Climbing Wall (50724752333).jpg',
  'File:Climbing wall at Complex Esportiu Municipal Guinardó.JPG',
  'File:Mojo wall (2).jpg',
  'File:Mojo wall.jpg',
  'File:ClimbingHolds 20211103 145113.jpg',
  'File:Indoor Climbing Holds.jpg',
  'File:Klettergriffe.jpg',
  'File:Sørmarka Arena 07.JPG',
  'File:DD-Kletterzentrum-SBB-07.jpg',
  'File:B14B0107.jpg',
];

/** Licences we can reuse with a credit line. Anything else is refused. */
export const LICENCIA_LIBRE = /^(CC0|CC BY(-SA)? [0-9.]+|Public domain)/i;

/** Commons metadata comes as HTML: keep the text only. */
export function textoPlano(html) {
  return String(html ?? '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
