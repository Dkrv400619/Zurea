import type { CoverPreset } from './NotionMediaPickers';

function svgSpace(body: string): string {
  const full = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 260' preserveAspectRatio='xMidYMid slice'>${body}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(full)}`;
}

const STARS_SM = `<g fill='#fff' opacity='0.8'><circle cx='42' cy='38' r='1.2'/><circle cx='96' cy='78' r='1'/><circle cx='148' cy='28' r='1.6'/><circle cx='210' cy='95' r='1.1'/><circle cx='275' cy='42' r='1.4'/><circle cx='340' cy='72' r='0.9'/><circle cx='412' cy='30' r='1.7'/><circle cx='488' cy='66' r='1.1'/><circle cx='555' cy='34' r='1.5'/><circle cx='635' cy='82' r='1'/><circle cx='712' cy='44' r='1.6'/><circle cx='768' cy='92' r='1.1'/><circle cx='65' cy='188' r='1.3'/><circle cx='178' cy='215' r='1'/><circle cx='295' cy='198' r='1.5'/><circle cx='465' cy='222' r='1.1'/><circle cx='618' cy='195' r='1.4'/><circle cx='742' cy='218' r='1.2'/></g>`;

export const SPACE_COVER_PRESETS: CoverPreset[] = [
  // ==================== 1. PLANETAS & LUAS ====================
  {
    id: 'space-saturn',
    label: 'Saturno & Anéis',
    category: 'Espaço · Planetas & Luas',
    value: svgSpace(
      `<defs><linearGradient id='bg' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#040714'/><stop offset='100%' stop-color='#14183a'/></linearGradient><radialGradient id='pl' cx='35%' cy='30%' r='65%'><stop offset='0%' stop-color='#fde68a'/><stop offset='55%' stop-color='#d97706'/><stop offset='100%' stop-color='#451a03'/></radialGradient></defs><rect width='800' height='260' fill='url(#bg)'/>${STARS_SM}<ellipse cx='420' cy='135' rx='170' ry='36' transform='rotate(-16 420 135)' fill='none' stroke='#fcd34d' stroke-width='14' stroke-opacity='0.32'/><ellipse cx='420' cy='135' rx='145' ry='28' transform='rotate(-16 420 135)' fill='none' stroke='#fef08a' stroke-width='5' stroke-opacity='0.55'/><circle cx='420' cy='135' r='68' fill='url(#pl)'/><path d='M 255 178 A 170 36 -16 0 0 585 92' fill='none' stroke='#fde68a' stroke-width='9' stroke-opacity='0.65'/>`
    ),
  },
  {
    id: 'space-earth',
    label: 'Planeta Terra Orbital',
    category: 'Espaço · Planetas & Luas',
    value: svgSpace(
      `<defs><linearGradient id='bg' x1='0' y1='0' x2='0' y2='1'><stop offset='0%' stop-color='#020617'/><stop offset='100%' stop-color='#0c1a3a'/></linearGradient><radialGradient id='atmo' cx='50%' cy='100%' r='70%'><stop offset='0%' stop-color='#38bdf8' stop-opacity='0.85'/><stop offset='55%' stop-color='#1d4ed8' stop-opacity='0.45'/><stop offset='100%' stop-color='#020617' stop-opacity='0'/></radialGradient><radialGradient id='earth' cx='50%' cy='20%' r='70%'><stop offset='0%' stop-color='#0ea5e9'/><stop offset='60%' stop-color='#1e3a8a'/><stop offset='100%' stop-color='#09132e'/></radialGradient></defs><rect width='800' height='260' fill='url(#bg)'/>${STARS_SM}<ellipse cx='400' cy='310' rx='540' ry='185' fill='url(#atmo)'/><ellipse cx='400' cy='325' rx='490' ry='155' fill='url(#earth)' stroke='#7dd3fc' stroke-width='3' stroke-opacity='0.85'/><path d='M 180 215 Q 260 195 340 218 T 520 205 T 670 225' fill='none' stroke='#e0f2fe' stroke-width='6' stroke-opacity='0.35' stroke-linecap='round'/>`
    ),
  },
  {
    id: 'space-mars',
    label: 'Marte Vermelho',
    category: 'Espaço · Planetas & Luas',
    value: svgSpace(
      `<defs><linearGradient id='bg' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#09040a'/><stop offset='100%' stop-color='#270c0c'/></linearGradient><radialGradient id='mars' cx='35%' cy='32%' r='65%'><stop offset='0%' stop-color='#fb923c'/><stop offset='55%' stop-color='#c2410c'/><stop offset='100%' stop-color='#431407'/></radialGradient></defs><rect width='800' height='260' fill='url(#bg)'/>${STARS_SM}<circle cx='510' cy='135' r='82' fill='url(#mars)'/><circle cx='485' cy='112' r='16' fill='#7c2d12' opacity='0.45'/><circle cx='540' cy='148' r='11' fill='#7c2d12' opacity='0.4'/><circle cx='498' cy='162' r='8' fill='#9a3412' opacity='0.5'/><circle cx='280' cy='92' r='14' fill='#cbd5e1' opacity='0.75'/><circle cx='276' cy='88' r='4' fill='#64748b' opacity='0.5'/>`
    ),
  },
  {
    id: 'space-moon',
    label: 'Lua Cheia & Crateras',
    category: 'Espaço · Planetas & Luas',
    value: svgSpace(
      `<defs><linearGradient id='bg' x1='0' y1='0' x2='0' y2='1'><stop offset='0%' stop-color='#020617'/><stop offset='100%' stop-color='#0f172a'/></linearGradient><radialGradient id='glow' cx='50%' cy='50%' r='50%'><stop offset='0%' stop-color='#e2e8f0' stop-opacity='0.35'/><stop offset='100%' stop-color='#e2e8f0' stop-opacity='0'/></radialGradient><radialGradient id='moon' cx='38%' cy='35%' r='65%'><stop offset='0%' stop-color='#f8fafc'/><stop offset='65%' stop-color='#cbd5e1'/><stop offset='100%' stop-color='#64748b'/></radialGradient></defs><rect width='800' height='260' fill='url(#bg)'/>${STARS_SM}<circle cx='400' cy='130' r='125' fill='url(#glow)'/><circle cx='400' cy='130' r='74' fill='url(#moon)'/><circle cx='375' cy='108' r='15' fill='#94a3b8' opacity='0.45'/><circle cx='425' cy='145' r='19' fill='#94a3b8' opacity='0.38'/><circle cx='418' cy='95' r='9' fill='#94a3b8' opacity='0.4'/><circle cx='368' cy='155' r='10' fill='#94a3b8' opacity='0.35'/>`
    ),
  },
  {
    id: 'space-jupiter',
    label: 'Júpiter Tempestade',
    category: 'Espaço · Planetas & Luas',
    value: svgSpace(
      `<defs><linearGradient id='bg' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#070510'/><stop offset='100%' stop-color='#1e1129'/></linearGradient><clipPath id='jc'><circle cx='390' cy='132' r='84'/></clipPath><linearGradient id='jb' x1='0' y1='0' x2='0' y2='1'><stop offset='0%' stop-color='#fed7aa'/><stop offset='25%' stop-color='#b45309'/><stop offset='48%' stop-color='#fef3c7'/><stop offset='72%' stop-color='#c2410c'/><stop offset='100%' stop-color='#451a03'/></linearGradient></defs><rect width='800' height='260' fill='url(#bg)'/>${STARS_SM}<g clip-path='url(#jc)'><circle cx='390' cy='132' r='84' fill='url(#jb)'/><rect x='300' y='92' width='185' height='14' fill='#9a3412' opacity='0.45'/><rect x='300' y='132' width='185' height='16' fill='#7c2d12' opacity='0.4'/><ellipse cx='422' cy='152' rx='22' ry='12' fill='#dc2626' opacity='0.8'/></g><circle cx='390' cy='132' r='84' fill='none' stroke='#fde68a' stroke-opacity='0.25' stroke-width='2'/>`
    ),
  },
  {
    id: 'space-neptune',
    label: 'Netuno Gelado',
    category: 'Espaço · Planetas & Luas',
    value: svgSpace(
      `<defs><linearGradient id='bg' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#020617'/><stop offset='100%' stop-color='#082f49'/></linearGradient><radialGradient id='nep' cx='32%' cy='30%' r='68%'><stop offset='0%' stop-color='#67e8f9'/><stop offset='50%' stop-color='#0284c7'/><stop offset='100%' stop-color='#1e1b4b'/></radialGradient></defs><rect width='800' height='260' fill='url(#bg)'/>${STARS_SM}<ellipse cx='410' cy='130' rx='150' ry='22' transform='rotate(12 410 130)' fill='none' stroke='#38bdf8' stroke-width='3' stroke-opacity='0.4'/><circle cx='410' cy='130' r='70' fill='url(#nep)'/><path d='M 355 115 Q 410 102 465 118' fill='none' stroke='#bae6fd' stroke-width='5' stroke-opacity='0.35' stroke-linecap='round'/><path d='M 352 145 Q 410 158 468 142' fill='none' stroke='#0369a1' stroke-width='7' stroke-opacity='0.45' stroke-linecap='round'/>`
    ),
  },

  // ==================== 2. GALÁXIAS & NEBULOSAS ====================
  {
    id: 'space-milkyway',
    label: 'Via Láctea Espiral',
    category: 'Espaço · Galáxias & Nebulosas',
    value: svgSpace(
      `<defs><linearGradient id='bg' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#03030c'/><stop offset='50%' stop-color='#120b2e'/><stop offset='100%' stop-color='#04081a'/></linearGradient><radialGradient id='core' cx='50%' cy='50%' r='50%'><stop offset='0%' stop-color='#fef08a' stop-opacity='0.95'/><stop offset='35%' stop-color='#a855f7' stop-opacity='0.5'/><stop offset='75%' stop-color='#2563eb' stop-opacity='0.22'/><stop offset='100%' stop-color='#000' stop-opacity='0'/></radialGradient></defs><rect width='800' height='260' fill='url(#bg)'/>${STARS_SM}<ellipse cx='400' cy='130' rx='310' ry='88' transform='rotate(-14 400 130)' fill='url(#core)'/><ellipse cx='400' cy='130' rx='240' ry='52' transform='rotate(-14 400 130)' fill='none' stroke='#e9d5ff' stroke-width='3' stroke-opacity='0.3' stroke-dasharray='18 14'/><ellipse cx='400' cy='130' rx='150' ry='30' transform='rotate(-14 400 130)' fill='none' stroke='#fde68a' stroke-width='2.5' stroke-opacity='0.45' stroke-dasharray='12 10'/>`
    ),
  },
  {
    id: 'space-orion-nebula',
    label: 'Nebulosa de Órion',
    category: 'Espaço · Galáxias & Nebulosas',
    value: svgSpace(
      `<defs><radialGradient id='n1' cx='28%' cy='45%' r='48%'><stop offset='0%' stop-color='#ec4899' stop-opacity='0.75'/><stop offset='65%' stop-color='#7e22ce' stop-opacity='0.35'/><stop offset='100%' stop-color='#030712' stop-opacity='0'/></radialGradient><radialGradient id='n2' cx='70%' cy='55%' r='45%'><stop offset='0%' stop-color='#06b6d4' stop-opacity='0.65'/><stop offset='65%' stop-color='#1d4ed8' stop-opacity='0.25'/><stop offset='100%' stop-color='#030712' stop-opacity='0'/></radialGradient></defs><rect width='800' height='260' fill='#050311'/><rect width='800' height='260' fill='url(#n1)'/><rect width='800' height='260' fill='url(#n2)'/>${STARS_SM}<circle cx='390' cy='132' r='4' fill='#fff'/><circle cx='390' cy='132' r='16' fill='#f472b6' opacity='0.35'/>`
    ),
  },
  {
    id: 'space-andromeda',
    label: 'Galáxia de Andrômeda',
    category: 'Espaço · Galáxias & Nebulosas',
    value: svgSpace(
      `<defs><radialGradient id='and' cx='50%' cy='50%' r='50%'><stop offset='0%' stop-color='#ffffff'/><stop offset='20%' stop-color='#93c5fd' stop-opacity='0.8'/><stop offset='55%' stop-color='#4f46e5' stop-opacity='0.35'/><stop offset='100%' stop-color='#020617' stop-opacity='0'/></radialGradient></defs><rect width='800' height='260' fill='#030616'/>${STARS_SM}<ellipse cx='400' cy='130' rx='320' ry='75' transform='rotate(18 400 130)' fill='url(#and)'/><ellipse cx='400' cy='130' rx='210' ry='36' transform='rotate(18 400 130)' fill='none' stroke='#bfdbfe' stroke-opacity='0.35' stroke-width='2'/>`
    ),
  },
  {
    id: 'space-pillars',
    label: 'Pilares da Criação',
    category: 'Espaço · Galáxias & Nebulosas',
    value: svgSpace(
      `<defs><linearGradient id='bg' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#042f2e'/><stop offset='50%' stop-color='#1e1b4b'/><stop offset='100%' stop-color='#451a03'/></linearGradient><linearGradient id='p1' x1='0' y1='0' x2='0' y2='1'><stop offset='0%' stop-color='#fbbf24' stop-opacity='0.85'/><stop offset='40%' stop-color='#92400e' stop-opacity='0.8'/><stop offset='100%' stop-color='#0c0a09'/></linearGradient></defs><rect width='800' height='260' fill='url(#bg)'/>${STARS_SM}<path d='M 170 260 L 210 85 Q 235 65 260 95 L 295 260 Z' fill='url(#p1)'/><path d='M 330 260 L 360 115 Q 385 95 415 125 L 440 260 Z' fill='url(#p1)' opacity='0.85'/><path d='M 495 260 L 520 145 Q 545 130 570 155 L 590 260 Z' fill='url(#p1)' opacity='0.75'/>`
    ),
  },
  {
    id: 'space-constellations',
    label: 'Céu & Constelações',
    category: 'Espaço · Galáxias & Nebulosas',
    value: svgSpace(
      `<defs><linearGradient id='bg' x1='0' y1='0' x2='0' y2='1'><stop offset='0%' stop-color='#020617'/><stop offset='60%' stop-color='#0f172a'/><stop offset='100%' stop-color='#1e3a8a'/></linearGradient></defs><rect width='800' height='260' fill='url(#bg)'/>${STARS_SM}<g stroke='#93c5fd' stroke-opacity='0.45' stroke-width='1.2' fill='none'><polyline points='120,160 190,110 265,135 335,75 415,105'/><polyline points='510,175 565,115 630,90 695,135 645,180 565,115'/></g><g fill='#e0f2fe'><circle cx='120' cy='160' r='3'/><circle cx='190' cy='110' r='3.5'/><circle cx='265' cy='135' r='3'/><circle cx='335' cy='75' r='4'/><circle cx='415' cy='105' r='3'/><circle cx='510' cy='175' r='3'/><circle cx='565' cy='115' r='3.5'/><circle cx='630' cy='90' r='3.5'/><circle cx='695' cy='135' r='3'/><circle cx='645' cy='180' r='2.8'/></g>`
    ),
  },
  {
    id: 'space-emerald-nebula',
    label: 'Nebulosa Esmeralda',
    category: 'Espaço · Galáxias & Nebulosas',
    value: svgSpace(
      `<defs><radialGradient id='e1' cx='35%' cy='50%' r='50%'><stop offset='0%' stop-color='#10b981' stop-opacity='0.75'/><stop offset='60%' stop-color='#065f46' stop-opacity='0.35'/><stop offset='100%' stop-color='#020617' stop-opacity='0'/></radialGradient><radialGradient id='e2' cx='72%' cy='40%' r='42%'><stop offset='0%' stop-color='#2dd4bf' stop-opacity='0.6'/><stop offset='100%' stop-color='#020617' stop-opacity='0'/></radialGradient></defs><rect width='800' height='260' fill='#020d0a'/><rect width='800' height='260' fill='url(#e1)'/><rect width='800' height='260' fill='url(#e2)'/>${STARS_SM}`
    ),
  },

  // ==================== 3. NAVES, ASTRONAUTAS & ALIENS ====================
  {
    id: 'space-astronaut',
    label: 'Astronauta Flutuando',
    category: 'Espaço · Naves, Astronautas & Aliens',
    value: svgSpace(
      `<defs><linearGradient id='bg' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#020617'/><stop offset='100%' stop-color='#172554'/></linearGradient><linearGradient id='visor' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#fbbf24'/><stop offset='100%' stop-color='#b45309'/></linearGradient></defs><rect width='800' height='260' fill='url(#bg)'/>${STARS_SM}<path d='M 0 240 Q 220 180 390 140' fill='none' stroke='#94a3b8' stroke-width='2' stroke-dasharray='6 4' opacity='0.5'/><g transform='translate(400 130) rotate(-14)'><rect x='-24' y='-6' width='48' height='54' rx='14' fill='#f8fafc'/><rect x='-34' y='2' width='12' height='36' rx='6' fill='#cbd5e1'/><rect x='22' y='2' width='12' height='36' rx='6' fill='#cbd5e1'/><rect x='-19' y='44' width='14' height='32' rx='7' fill='#e2e8f0'/><rect x='5' y='44' width='14' height='32' rx='7' fill='#e2e8f0'/><circle cx='0' cy='-26' r='26' fill='#f8fafc'/><ellipse cx='3' cy='-26' rx='18' ry='14' fill='url(#visor)'/><ellipse cx='-3' cy='-31' rx='5' ry='3' fill='#fef9c3' opacity='0.75'/><rect x='-10' y='10' width='20' height='12' rx='3' fill='#3b82f6'/></g>`
    ),
  },
  {
    id: 'space-rocket',
    label: 'Foguete Decolando',
    category: 'Espaço · Naves, Astronautas & Aliens',
    value: svgSpace(
      `<defs><linearGradient id='bg' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#030712'/><stop offset='60%' stop-color='#1e1b4b'/><stop offset='100%' stop-color='#312e81'/></linearGradient><linearGradient id='flame' x1='0' y1='0' x2='0' y2='1'><stop offset='0%' stop-color='#fef08a'/><stop offset='50%' stop-color='#f97316'/><stop offset='100%' stop-color='#dc2626' stop-opacity='0'/></linearGradient></defs><rect width='800' height='260' fill='url(#bg)'/>${STARS_SM}<g transform='translate(430 125) rotate(42)'><path d='M -10 38 L 0 115 L 10 38 Z' fill='url(#flame)'/><path d='M 0 -55 C 22 -28 24 12 18 38 L -18 38 C -24 12 -22 -28 0 -55 Z' fill='#f8fafc'/><path d='M 0 -55 C 12 -38 16 -24 17 -16 L -17 -16 C -16 -24 -12 -38 0 -55 Z' fill='#ef4444'/><path d='M -18 16 L -34 42 L -16 38 Z' fill='#ef4444'/><path d='M 18 16 L 34 42 L 16 38 Z' fill='#ef4444'/><circle cx='0' cy='4' r='9' fill='#38bdf8' stroke='#1e293b' stroke-width='3'/></g>`
    ),
  },
  {
    id: 'space-starship',
    label: 'Nave Estelar',
    category: 'Espaço · Naves, Astronautas & Aliens',
    value: svgSpace(
      `<defs><linearGradient id='bg' x1='0' y1='0' x2='1' y2='0'><stop offset='0%' stop-color='#020617'/><stop offset='55%' stop-color='#0f172a'/><stop offset='100%' stop-color='#1e1b4b'/></linearGradient><linearGradient id='beam' x1='1' y1='0' x2='0' y2='0'><stop offset='0%' stop-color='#38bdf8' stop-opacity='0.9'/><stop offset='100%' stop-color='#38bdf8' stop-opacity='0'/></linearGradient></defs><rect width='800' height='260' fill='url(#bg)'/>${STARS_SM}<polygon points='360,130 100,115 100,145' fill='url(#beam)'/><g transform='translate(430 130)'><polygon points='95,0 -35,-24 -15,0 -35,24' fill='#cbd5e1'/><polygon points='75,0 -20,-12 -8,0 -20,12' fill='#64748b'/><polygon points='48,0 12,-7 12,7' fill='#38bdf8'/><circle cx='-24' cy='0' r='7' fill='#7dd3fc'/></g>`
    ),
  },
  {
    id: 'space-ufo',
    label: 'OVNI Alienígena',
    category: 'Espaço · Naves, Astronautas & Aliens',
    value: svgSpace(
      `<defs><linearGradient id='bg' x1='0' y1='0' x2='0' y2='1'><stop offset='0%' stop-color='#020617'/><stop offset='75%' stop-color='#052e16'/><stop offset='100%' stop-color='#022c22'/></linearGradient><linearGradient id='ray' x1='0' y1='0' x2='0' y2='1'><stop offset='0%' stop-color='#4ade80' stop-opacity='0.65'/><stop offset='100%' stop-color='#4ade80' stop-opacity='0'/></linearGradient></defs><rect width='800' height='260' fill='url(#bg)'/>${STARS_SM}<polygon points='375,118 425,118 495,260 305,260' fill='url(#ray)'/><ellipse cx='400' cy='102' rx='36' ry='22' fill='#86efac' opacity='0.85'/><ellipse cx='400' cy='112' rx='82' ry='18' fill='#94a3b8'/><ellipse cx='400' cy='108' rx='76' ry='12' fill='#cbd5e1'/><g fill='#22c55e'><circle cx='352' cy='114' r='4'/><circle cx='384' cy='118' r='4'/><circle cx='416' cy='118' r='4'/><circle cx='448' cy='114' r='4'/></g>`
    ),
  },
  {
    id: 'space-alien-world',
    label: 'Planeta Alienígena',
    category: 'Espaço · Naves, Astronautas & Aliens',
    value: svgSpace(
      `<defs><linearGradient id='bg' x1='0' y1='0' x2='0' y2='1'><stop offset='0%' stop-color='#1e1b4b'/><stop offset='55%' stop-color='#701a75'/><stop offset='100%' stop-color='#0f172a'/></linearGradient></defs><rect width='800' height='260' fill='url(#bg)'/>${STARS_SM}<circle cx='560' cy='78' r='44' fill='#2dd4bf' opacity='0.85'/><circle cx='638' cy='58' r='18' fill='#f472b6' opacity='0.85'/><path d='M 0 205 Q 160 155 340 195 T 800 185 L 800 260 L 0 260 Z' fill='#090d1f'/><path d='M 0 225 Q 240 185 480 222 T 800 212 L 800 260 L 0 260 Z' fill='#030712'/><g stroke='#a855f7' stroke-width='2' opacity='0.7'><line x1='150' y1='220' x2='150' y2='175'/><circle cx='150' cy='172' r='8' fill='#c084fc'/><line x1='185' y1='228' x2='185' y2='190'/><circle cx='185' cy='187' r='6' fill='#2dd4bf'/></g>`
    ),
  },
  {
    id: 'space-station',
    label: 'Estação Orbital',
    category: 'Espaço · Naves, Astronautas & Aliens',
    value: svgSpace(
      `<defs><linearGradient id='bg' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#020617'/><stop offset='100%' stop-color='#0c1f3f'/></linearGradient></defs><rect width='800' height='260' fill='url(#bg)'/>${STARS_SM}<g transform='translate(400 128) rotate(-8)'><rect x='-150' y='-4' width='300' height='8' rx='3' fill='#94a3b8'/><rect x='-24' y='-16' width='48' height='32' rx='8' fill='#e2e8f0'/><rect x='-135' y='-56' width='42' height='46' rx='2' fill='#1d4ed8' stroke='#93c5fd' stroke-width='1.5'/><rect x='-135' y='10' width='42' height='46' rx='2' fill='#1d4ed8' stroke='#93c5fd' stroke-width='1.5'/><rect x='93' y='-56' width='42' height='46' rx='2' fill='#1d4ed8' stroke='#93c5fd' stroke-width='1.5'/><rect x='93' y='10' width='42' height='46' rx='2' fill='#1d4ed8' stroke='#93c5fd' stroke-width='1.5'/><circle cx='0' cy='0' r='7' fill='#38bdf8'/></g>`
    ),
  },

  // ==================== 4. SOL, ESTRELAS & FENÔMENOS ====================
  {
    id: 'space-sun',
    label: 'Sol & Erupção Solar',
    category: 'Espaço · Sol, Estrelas & Fenômenos',
    value: svgSpace(
      `<defs><radialGradient id='sun' cx='50%' cy='115%' r='80%'><stop offset='0%' stop-color='#fef9c3'/><stop offset='35%' stop-color='#f59e0b'/><stop offset='65%' stop-color='#dc2626' stop-opacity='0.75'/><stop offset='100%' stop-color='#09040a' stop-opacity='0'/></radialGradient></defs><rect width='800' height='260' fill='#0a0406'/>${STARS_SM}<rect width='800' height='260' fill='url(#sun)'/><ellipse cx='400' cy='310' rx='360' ry='145' fill='#fef08a' opacity='0.9'/><path d='M 230 198 Q 275 115 320 185' fill='none' stroke='#fb923c' stroke-width='5' stroke-opacity='0.75'/><path d='M 505 182 Q 555 125 585 202' fill='none' stroke='#facc15' stroke-width='4' stroke-opacity='0.7'/>`
    ),
  },
  {
    id: 'space-supernova',
    label: 'Supernova Explosão',
    category: 'Espaço · Sol, Estrelas & Fenômenos',
    value: svgSpace(
      `<defs><radialGradient id='sn' cx='50%' cy='50%' r='52%'><stop offset='0%' stop-color='#ffffff'/><stop offset='18%' stop-color='#38bdf8'/><stop offset='42%' stop-color='#a855f7' stop-opacity='0.75'/><stop offset='72%' stop-color='#f97316' stop-opacity='0.35'/><stop offset='100%' stop-color='#020617' stop-opacity='0'/></radialGradient></defs><rect width='800' height='260' fill='#020410'/>${STARS_SM}<circle cx='400' cy='130' r='180' fill='url(#sn)'/><circle cx='400' cy='130' r='96' fill='none' stroke='#7dd3fc' stroke-width='2' stroke-opacity='0.45'/><circle cx='400' cy='130' r='132' fill='none' stroke='#f472b6' stroke-width='1.5' stroke-opacity='0.3' stroke-dasharray='10 8'/><line x1='240' y1='130' x2='560' y2='130' stroke='#fff' stroke-width='2' stroke-opacity='0.75'/><line x1='400' y1='20' x2='400' y2='240' stroke='#fff' stroke-width='2' stroke-opacity='0.75'/>`
    ),
  },
  {
    id: 'space-eclipse',
    label: 'Eclipse Solar Total',
    category: 'Espaço · Sol, Estrelas & Fenômenos',
    value: svgSpace(
      `<defs><radialGradient id='cor' cx='50%' cy='50%' r='50%'><stop offset='38%' stop-color='#fef08a' stop-opacity='0.95'/><stop offset='58%' stop-color='#f97316' stop-opacity='0.45'/><stop offset='100%' stop-color='#000000' stop-opacity='0'/></radialGradient></defs><rect width='800' height='260' fill='#020205'/>${STARS_SM}<circle cx='400' cy='130' r='125' fill='url(#cor)'/><circle cx='400' cy='130' r='62' fill='#000000' stroke='#fef08a' stroke-width='2.5'/><circle cx='444' cy='86' r='8' fill='#ffffff'/><circle cx='444' cy='86' r='22' fill='#fef08a' opacity='0.5'/>`
    ),
  },
  {
    id: 'space-blackhole',
    label: 'Buraco Negro',
    category: 'Espaço · Sol, Estrelas & Fenômenos',
    value: svgSpace(
      `<defs><radialGradient id='bh' cx='50%' cy='50%' r='50%'><stop offset='25%' stop-color='#fb923c' stop-opacity='0.95'/><stop offset='55%' stop-color='#ea580c' stop-opacity='0.4'/><stop offset='100%' stop-color='#000' stop-opacity='0'/></radialGradient></defs><rect width='800' height='260' fill='#020104'/>${STARS_SM}<circle cx='400' cy='130' r='115' fill='url(#bh)'/><ellipse cx='400' cy='130' rx='225' ry='26' fill='none' stroke='#fed7aa' stroke-width='10' stroke-opacity='0.75'/><ellipse cx='400' cy='130' rx='185' ry='18' fill='none' stroke='#f97316' stroke-width='4' stroke-opacity='0.9'/><circle cx='400' cy='130' r='54' fill='#000000' stroke='#fdba74' stroke-width='2'/>`
    ),
  },
  {
    id: 'space-asteroids',
    label: 'Cinturão de Asteroides',
    category: 'Espaço · Sol, Estrelas & Fenômenos',
    value: svgSpace(
      `<defs><linearGradient id='bg' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#05070e'/><stop offset='100%' stop-color='#181826'/></linearGradient></defs><rect width='800' height='260' fill='url(#bg)'/>${STARS_SM}<line x1='80' y1='40' x2='240' y2='110' stroke='#fde68a' stroke-width='2' stroke-opacity='0.7'/><line x1='520' y1='35' x2='680' y2='95' stroke='#93c5fd' stroke-width='2' stroke-opacity='0.7'/><polygon points='250,115 280,98 308,118 296,148 262,152 242,134' fill='#57534e' stroke='#a8a29e' stroke-width='1.5'/><polygon points='455,145 495,128 525,152 512,188 468,185' fill='#44403c' stroke='#78716c' stroke-width='1.5'/><polygon points='625,105 648,96 664,114 652,134 628,128' fill='#57534e' stroke='#a8a29e' stroke-width='1.2'/><circle cx='274' cy='125' r='6' fill='#292524'/><circle cx='486' cy='158' r='8' fill='#292524'/>`
    ),
  },
  {
    id: 'space-comet',
    label: 'Cometa Estelar',
    category: 'Espaço · Sol, Estrelas & Fenômenos',
    value: svgSpace(
      `<defs><linearGradient id='bg' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#020617'/><stop offset='100%' stop-color='#1e1b4b'/></linearGradient><linearGradient id='tail' x1='1' y1='1' x2='0' y2='0'><stop offset='0%' stop-color='#e0f2fe' stop-opacity='0.95'/><stop offset='40%' stop-color='#38bdf8' stop-opacity='0.55'/><stop offset='100%' stop-color='#38bdf8' stop-opacity='0'/></linearGradient></defs><rect width='800' height='260' fill='url(#bg)'/>${STARS_SM}<polygon points='540,165 130,30 165,12 548,155' fill='url(#tail)'/><polygon points='540,165 190,72 205,58 545,160' fill='url(#tail)' opacity='0.6'/><circle cx='545' cy='162' r='18' fill='#7dd3fc' opacity='0.45'/><circle cx='545' cy='162' r='9' fill='#ffffff'/>`
    ),
  },
];
