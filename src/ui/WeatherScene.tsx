import { memo, useId } from 'react';
import { Cloud, CloudFog, CloudRain, Moon, Rainbow, Sparkles, Sun, Wind, type LucideIcon } from 'lucide-react';
import type { WeatherType } from '../core/petTypes';
import { isWeatherNight, weatherInfo } from '../core/weather';
import '../styles/weather.css';

const weatherIcons: Record<WeatherType, LucideIcon> = {
  sunny: Sun, cloudy: Cloud, rainy: CloudRain, breezy: Wind, foggy: CloudFog, rainbow: Rainbow, meteor: Sparkles,
};

export const weatherDisplay = (weather: WeatherType, time: number) => {
  const night = isWeatherNight(time);
  const clearNight = night && weather === 'sunny';
  return { night, label: clearNight ? '晴夜' : weatherInfo[weather].label, Icon: clearNight ? Moon : weatherIcons[weather] };
};

interface SkyProps {
  weather: WeatherType;
  night: boolean;
  width: number;
  height: number;
}

const skies: Record<WeatherType, [string, string]> = {
  sunny: ['#72c8ed', '#fff7d0'], cloudy: ['#9ebdd2', '#faead8'], rainy: ['#698ba8', '#bfd7e1'],
  breezy: ['#7bcae6', '#e7f6d6'], foggy: ['#afc3c6', '#f1f0dc'], rainbow: ['#83c6ed', '#ffedcb'],
  meteor: ['#202451', '#a58dcd'],
};

const cloud = 'M0 0c-16-3-12-22 5-21 0-18 24-26 36-13 18-33 62-18 62 9 21-9 39 4 36 18 15-3 18 6 11 7Z';
const star = 'M0-9Q1-1 7 0Q1 1 0 9Q-1 1-7 0Q-1-1 0-9';

// A common horizon for the window, farm and fishing scenes. Scale clouds and
// terrain to the view, keeping the sun and moon round even in a narrow window.
export const WeatherSky = memo(({ weather, night, width, height }: SkyProps) => {
  const id = 'sky' + useId().replace(/:/g, '');
  const stars = night || weather === 'meteor';
  const overcast = weather === 'rainy' || weather === 'foggy' || weather === 'cloudy';
  const [top, bottom] = !night || weather === 'meteor' ? skies[weather] : overcast ? ['#36485f', '#8396ad'] : ['#263761', '#929ccc'];
  const sunSize = Math.min(width * .065, height * .16);
  return <g aria-hidden="true">
    <defs>
      <linearGradient id={id} x2="0" y2="1"><stop stopColor={top} /><stop offset="1" stopColor={bottom} /></linearGradient>
      <radialGradient id={id + 'light'}><stop stopColor="#fffaca" stopOpacity=".82" /><stop offset="1" stopColor="#fffaca" stopOpacity="0" /></radialGradient>
    </defs>
    <rect width={width} height={height} fill={`url(#${id})`} />
    {!overcast && <g transform={`translate(${width * .74} ${height * .32}) scale(${sunSize})`}>
      <circle r="2.9" fill={`url(#${id}light)`} opacity={stars ? .52 : .88} />
      {stars ? <path d="M.28-.96A1 1 0 1 0 .95.3A.86.86 0 0 1 .28-.96" fill="#fff2c7" /> : <circle r="1" fill="#fffbe0" />}
    </g>}
    <g transform={`scale(${width / 600} ${height / 180})`}>
      {stars && !overcast && <g fill="#fff9ce">
        {Array.from({ length: 45 }, (_, i) => <circle key={i} cx={(37 + i * 137) % 590} cy={5 + (i * 67) % 128} r={i % 4 ? 1.2 : 2.1} opacity={i % 3 ? .9 : .5} />)}
        {[85, 203, 330, 504, 555].map((x, i) => <path key={x} d={star} transform={`translate(${x} ${23 + x % 73}) scale(${i % 2 ? .7 : 1})`} />)}
      </g>}
      {weather === 'meteor' && [[127, 72], [332, 44], [460, 86], [212, 97]].map(([x, y], i) =>
        <g key={x} transform={`translate(${x} ${y})`}><g className="sky-meteor" style={{ animationDelay: `-${i * 1.3}s` }}>
          <path d="M0-3L114-48 2 3Z" fill="#d1e6ff" opacity=".75" /><path d={star} fill="#fff4b5" /><circle r="3.5" fill="white" />
        </g></g>)}
      {weather === 'rainbow' && <g fill="none" opacity=".88">
        {['#f88485', '#ffb370', '#ffeb8c', '#84dcac', '#79c6fa', '#b2a0ed'].map((color, i) =>
          <path key={color} d={`M${86 + i * 8} 152C${126 + i * 8} ${-20 + i * 9} ${464 - i * 8} ${-20 + i * 9} ${514 - i * 8} 152`} stroke={color} strokeWidth="8" />)}
      </g>}
      {weather !== 'meteor' && <g fill={stars ? '#c2cfe4' : weather === 'rainy' ? '#d6e3ec' : '#fffff6'} opacity={stars ? .22 : .8}>
        <g className={weather === 'breezy' ? 'sky-drift' : undefined}>
          <path d={cloud} transform="translate(35 76) scale(.82)" /><path d={cloud} transform="translate(497 97) scale(.68)" />
          <path d={cloud} transform="translate(212 53) scale(.36)" opacity=".65" />
        </g>
        {overcast && <><path d={cloud} transform="translate(115 101) scale(1.25)" /><path d={cloud} transform="translate(333 66) scale(1.42)" />
          <path d={cloud} transform="translate(452 103) scale(1.2)" /><path d={cloud} transform="translate(-72 40) scale(1.3)" /></>}
      </g>}
    </g>
  </g>;
});

export const WeatherAir = memo(({ weather, width, height }: Omit<SkyProps, 'night'>) => {
  const id = 'rain' + useId().replace(/:/g, '');
  if (weather === 'rainy') return <svg width={width} height={height} overflow="hidden" aria-hidden="true" pointerEvents="none">
    <defs><pattern id={id} patternUnits="userSpaceOnUse" width="76" height="76">
      <path d="M10 5l-4 12M44 14l-6 18M69 52l-4 12M23 41l-5 15M51 61l-2 6" stroke="#effcff" strokeWidth="2.3" strokeLinecap="round" opacity=".76" />
    </pattern></defs>
    <rect className="sky-rain" x="-76" y="-76" width={width + 152} height={height + 152} fill={`url(#${id})`} />
  </svg>;
  if (weather === 'foggy') return <g transform={`scale(${width / 600} ${height / 180})`} fill="#f9fffb" pointerEvents="none">
    <rect width="600" height="180" opacity=".28" />
    <g className="sky-drift" opacity=".53">
      <path d="M-100 70Q78 36 260 78T700 57V99Q520 121 320 98T-100 103Z" />
      <path d="M-100 136Q120 99 285 130T700 126V151Q480 157 270 145T-100 156Z" />
      <path d="M55 46h171M337 114h215M246 36h96" stroke="#f9fffb" strokeWidth="9" strokeLinecap="round" />
    </g>
  </g>;
  if (weather === 'breezy') return <g transform={`scale(${width / 600} ${height / 180})`} pointerEvents="none">
    <g className="sky-drift" fill="none" stroke="#fffef0" strokeWidth="3" opacity=".85" strokeLinecap="round">
      <path d="M11 92q61-16 118-3t69-7c5-17-20-17-20-4M68 107q46-9 99 2M368 66q110-25 162-3t58-12" />
      <path d="M221 92q9-18 31-9-12 19-31 9M392 83q15-12 30 3-22 11-30-3" fill="#9cc36c" stroke="none" />
    </g>
  </g>;
  return null;
});
