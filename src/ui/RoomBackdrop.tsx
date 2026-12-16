import { memo, useId } from 'react';
import type { WeatherType } from '../core/petTypes';
import type { Season } from '../core/season';
import { WeatherAir, WeatherSky } from './WeatherScene';
import { useSceneSize } from './useSceneSize';

interface RoomProps { season: Season; weather: WeatherType; night: boolean }

const seasons = {
  spring: { hill: '#a7ce84', leaf: '#6ca47c', blossom: '#ffc7cc', drape: '#80b7a6' },
  summer: { hill: '#9bcb7d', leaf: '#438c72', blossom: '#ffe79c', drape: '#71b7c2' },
  autumn: { hill: '#e6bb72', leaf: '#b66644', blossom: '#f99c58', drape: '#d58b66' },
  winter: { hill: '#e4eff4', leaf: '#759e9e', blossom: '#ffffff', drape: '#8199bb' },
};

const Curtain = ({ color }: { color: string }) => <g strokeLinecap="round" strokeLinejoin="round">
  <path d="M-29-9Q-33 46-17 93Q-39 142-34 196Q-21 204-10 197Q3 204 12 193Q16 139-3 97Q33 52 47-9Z" fill={color} stroke="#79574b" strokeWidth="3" />
  <path d="M-18-6Q-24 41-9 93M10-6Q7 47-8 93M32-6Q20 56-6 96M-10 105Q-24 169-20 193M-5 105Q1 153-1 190" stroke="#fffde5" opacity=".45" strokeWidth="4" fill="none" />
  <path d="M-22 90l23 5-1 11-24-5Z" fill="#ffcf77" stroke="#845d45" strokeWidth="2" />
  <path d="M-13 101l6 17 3-16" stroke="#ba7342" strokeWidth="3" fill="none" />
  <circle cx="-7" cy="118" r="4" fill="#ffdf8f" />
  {[[-6, 22], [22, 10], [-18, 58], [2, 48], [-16, 145], [-3, 171], [-25, 184]].map(([x, y]) =>
    <path key={y} transform={`translate(${x} ${y})`} fill="#fff5cd" d="M0-6Q1-1 5 0Q1 1 0 6Q-1 1-5 0Q-1-1 0-6" />)}
</g>;

const FlowerPot = ({ blossom }: { blossom: string }) => <g strokeLinejoin="round">
  {[-43, -18, 12, 37, 65].map((a, i) => <g key={a} transform={`translate(0 -27) rotate(${a})`}>
    <path d="M0 0Q-24-29 0-46Q19-22 0 0" fill={i % 2 ? '#539676' : '#8ab36e'} stroke="#4f7855" strokeWidth="2" />
    <path d="M0-6L0-33" stroke="#d4df92" strokeWidth="2" />
  </g>)}
  {[-22, 4, 22].map((x, i) => <g key={x} transform={`translate(${x} ${i === 1 ? -73 : -55})`}>
    {[0, 72, 144, 216, 288].map(a => <ellipse key={a} cy="-6" rx="5" ry="7" transform={`rotate(${a})`} fill={blossom} />)}
    <circle r="4.5" fill="#df9344" />
  </g>)}
  <path d="M-25-34H25L19-5Q18 1 12 1H-12Q-19 1-20-5Z" fill="#df8862" stroke="#885a44" strokeWidth="3" />
  <rect x="-29" y="-39" width="58" height="11" rx="5" fill="#ffc58e" stroke="#885a44" strokeWidth="3" />
  <path d="M-18-17L-9-10 0-17 9-10 18-17" fill="none" stroke="#ffe1ac" strokeWidth="3" />
</g>;

const WindowView = ({ season, weather, night, width: w }: RoomProps & { width: number }) => {
  const palette = seasons[season];
  return <g>
    <rect x="-14" y="-12" width={w + 29} height="208" rx="12" fill="#875437" opacity=".2" />
    <rect x="-10" y="-9" width={w + 20} height="198" rx="9" fill="#edb981" stroke="#865844" strokeWidth="4" />
    <svg width={w} height="180" overflow="hidden">
      <WeatherSky width={w} height={180} weather={weather} night={night} />
      <g transform={`scale(${w / 360} 1)`}>
        <path d="M0 118L61 71Q69 64 80 70L146 117 235 70Q246 64 257 74L360 137V180H0Z" fill={night ? '#4a5980' : '#8bb9c1'} />
        <path d="M43 85L61 71Q69 64 80 70L104 87 82 81 72 88 60 80Z" fill="#e0f0ee" />
        <path d="M0 105Q77 142 173 110T360 119V180H0Z" fill={night ? '#455d76' : palette.hill} />
        <path d="M235 116Q160 125 151 154L227 180H266Q129 140 235 116" fill={night ? '#95b0bd' : '#c7e9ef'} />
        <path d="M0 157Q80 119 141 145T360 126V180H0Z" fill={night ? '#3c5363' : palette.leaf} />
      </g>
      <g transform={`translate(${w * .19} 127)`}>
        <path d="M-16 0V-22L0-36 16-22V0Z" fill="#f9e4b6" />
        <path d="M-21-19L0-39 21-19" stroke="#ae5e43" strokeWidth="6" strokeLinejoin="round" fill="none" />
        <path d="M-4 0v-13h8V0" fill="#946046" /><circle cy="-22" r="5" fill={night ? '#ffe989' : '#689fae'} />
      </g>
      {[.06, .32, .82, .93].map((v, i) => <g key={v} transform={`translate(${w * v} ${160 - i % 2 * 13})`}>
        <path d="M0-48v55" stroke="#806951" strokeWidth="5" />
        <path d="M0-67Q-11-60-13-47L-9-46Q-20-39-20-29L-15-27Q-25-20-25-10Q0-3 25-10Q25-20 15-27L20-29Q20-39 9-46L13-47Q11-60 0-67" fill={night ? '#30495a' : palette.leaf} />
        <path d="M-14-45Q0-41 12-47M-18-29Q0-24 19-30" fill="none" stroke={night ? '#63768d' : palette.hill} strokeWidth="4" />
      </g>)}
      <WeatherAir width={w} height={180} weather={weather} />
      <path d="M32 0L0 37V87L81 0ZM96 0L0 110V127L114 0Z" fill="#fff" opacity=".13" />
    </svg>
    <path d={`M${w / 2} 0v180M0 73H${w}`} stroke="#926749" strokeWidth="10" />
    <path d={`M${w / 2 - 1} 0v180M0 72H${w}`} stroke="#ffe1a8" strokeWidth="6" />
    <rect x="-37" y="179" width={w + 74} height="14" rx="6" fill="#efb176" stroke="#915c41" strokeWidth="3" />
    <path d={`M-27 183H${w + 27}`} stroke="#ffdfac" strokeWidth="4" />
    <path d={`M-36-14H${w + 36}`} stroke="#865842" strokeWidth="10" strokeLinecap="round" />
    <Curtain color={palette.drape} /><g transform={`translate(${w}) scale(-1 1)`}><Curtain color={palette.drape} /></g>
  </g>;
};

const ReadingCorner = ({ glow }: { glow: string }) => <g strokeLinejoin="round" stroke="#7c5340" strokeWidth="3">
  <ellipse cx="75" cy="93" rx="93" ry="11" fill="#915836" stroke="none" opacity=".2" />
  <path d="M9 66v27h13l6-27M128 66l4 27h13V66" fill="#aa704a" />
  <rect x="4" y="3" width="146" height="76" rx="8" fill="#c28654" />
  <rect x="14" y="14" width="125" height="54" rx="4" fill="#946047" />
  {[0, 1, 2, 3].map((i) => <g key={i} transform={`translate(${20 + i * 15} 66) rotate(${i === 3 ? 12 : 0})`}>
    <rect y={-40 + i % 2 * 6} width="14" height={40 - i % 2 * 6} rx="2" fill={['#86b39e', '#e9b169', '#a9c7c3', '#e88570'][i]} strokeWidth="2" />
    <path d="M3-8h8M3-13h8" stroke="#fff0ce" strokeWidth="2" />
  </g>)}
  <path d="M91 35h45l-2 30H94Z" fill="#e8b879" /><path d="M105 45h16" strokeWidth="6" strokeLinecap="round" />
  <rect x="-3" y="-6" width="159" height="15" rx="6" fill="#ebaf75" />
  <path d="M5-2h141" stroke="#ffe2ae" strokeLinecap="round" />
  <circle cx="107" cy="-67" r="131" stroke="none" fill={`url(#${glow})`} />
  <path d="M107-63v49" strokeWidth="7" /><ellipse cx="107" cy="-11" rx="24" ry="6" fill="#bb7b49" />
  <path d="M74-48L88-91Q107-98 126-91L140-48Q109-36 74-48Z" fill="#ffdf87" />
  <path d="M95-87L88-52M117-87L125-52" stroke="#fff3b8" strokeWidth="5" />
  <path d="M23-28h32v21H23Z" fill="#f7ead2" /><path d="M55-24q19-3 10 10l-10 2" fill="none" />
  <path d="M30-35q-8-7 0-12M41-36q-8-6 0-14" stroke="#fff7de" strokeLinecap="round" opacity=".8" fill="none" />
</g>;

export const RoomBackdrop = memo((props: RoomProps) => {
  const { season, night, weather } = props;
  const { ref, width, height } = useSceneSize();
  const w = Math.max(370, Math.round(width * 420 / height));
  const id = 'room' + useId().replace(/:/g, '');
  const palette = seasons[season];
  const sun = !night && (weather === 'sunny' || weather === 'rainbow');
  const left = Math.max(39, w * .09);
  const windowWidth = Math.min(w * .53, 520);
  const furniture = Math.min(1, w / 580);
  return <div ref={ref} className="room-art" aria-hidden="true">
    <svg viewBox={`0 0 ${w} 420`} preserveAspectRatio="none">
      <defs>
        <linearGradient id={id + 'wall'} x2="0" y2="1">
          <stop stopColor={night ? '#746279' : '#f4cd9f'} /><stop offset=".55" stopColor={night ? '#ac8491' : '#fff1ce'} />
          <stop offset="1" stopColor={night ? '#8a7086' : '#ebc899'} />
        </linearGradient>
        <radialGradient id={id + 'lamp'}><stop stopColor="#fff4b5" stopOpacity=".92" /><stop offset="1" stopColor="#ffcd69" stopOpacity="0" /></radialGradient>
        <pattern id={id + 'plank'} width="211" height="72" patternUnits="userSpaceOnUse">
          <path d="M0 1h211M0 37h211M37 0v37M148 37v35" stroke="#995c39" strokeWidth="2" />
          <path d="M0 4h211M0 40h211M38 16h25M93 55q19 3 37 0M72 25h47" fill="none" stroke="#ffdfa5" strokeWidth="2" />
        </pattern>
      </defs>
      <rect width={w} height="302" fill={`url(#${id}wall)`} />
      <path d={`M0 0H${w}v19H0ZM0 281H${w}v22H0Z`} fill="#c08057" stroke="#935d47" strokeWidth="3" />
      <path d={`M0 12H${w}M0 286H${w}`} stroke="#f0bc82" strokeWidth="5" />
      <rect y="304" width={w} height="116" fill={night ? '#ab7c66' : '#e7a973'} />
      <rect y="304" width={w} height="116" fill={`url(#${id}plank)`} opacity=".49" />
      <g transform={`translate(${w / 2} 361)`}>
        <ellipse cy="4" rx={w * .33} ry="47" fill="#825745" opacity=".44" />
        <ellipse rx={w * .33} ry="46" fill={palette.drape} stroke="#83604b" strokeWidth="3" />
        <ellipse rx={w * .31} ry="41" stroke="#fff2c5" strokeWidth="4" strokeDasharray="9 6" fill="none" />
        <ellipse rx={w * .285} ry="35" fill="#ffe6af" />
      </g>
      <g transform={`translate(${left} 69)`}><WindowView {...props} width={windowWidth} /></g>
      {sun && <path d={`M${left + 20} 248l130 149 100-7-141-142ZM${left + 122} 248l142 141 197-32-181-109Z`} fill="#fffbd1" opacity=".35" />}
      <g transform={`translate(${w * .83} 111) scale(${furniture})`}>
        <path d="M-39 2L0-28 40 2" stroke="#785047" fill="none" strokeWidth="3" />
        <circle cy="-28" r="5" fill="#734a39" />
        <rect x="-54" y="-3" width="108" height="67" rx="5" fill="#bf7f51" stroke="#80533c" strokeWidth="3" />
        <rect x="-46" y="4" width="92" height="52" rx="2" fill="#fff6d9" />
        <circle cx="18" cy="22" r="11" fill="#ffb65e" />
        <path d="M-41 44L-13 14 6 34 20 27 41 44V50H-41Z" fill={palette.drape} />
        <path d="M-41 47Q-3 29 5 39T41 42V50H-41Z" fill="#628d77" />
      </g>
      <g transform={`translate(${left + 24} 249) scale(${.83 * furniture})`}><FlowerPot blossom={palette.blossom} /></g>
      <g transform={`translate(${w - 178 * furniture} ${339 - 93 * furniture}) scale(${furniture})`}><ReadingCorner glow={id + 'lamp'} /></g>
      <g transform={`translate(${w * .115} 340) scale(${furniture})`}>
        <ellipse cy="2" rx="76" ry="9" opacity=".22" fill="#8a563c" />
        {['#bd7061', '#f6b774', '#7db2a1'].map((color, i) => <g key={color} transform={`translate(${i % 2 * 8} ${-i * 17})`}>
          <rect x="-58" y="-20" width="103" height="19" rx="8" fill={color} stroke="#875347" strokeWidth="3" />
          <path d="M-31-14h61M-31-8h42" stroke="#fff1c6" strokeWidth="3" />
        </g>)}
      </g>
      {night && <rect width={w} height="420" fill="#282454" opacity=".15" />}
    </svg>
  </div>;
});
