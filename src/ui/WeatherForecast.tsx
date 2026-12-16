import { useState } from 'react';
import type { WeatherType } from '../core/petTypes';
import { getWeatherForDate, nextWeatherChange, weatherInfo, weatherTypes } from '../core/weather';
import { t } from '../i18n';
import { WeatherAir, WeatherSky, weatherDisplay } from './WeatherScene';

const timeLabel = (time: number) => {
  const date = new Date(time);
  return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:00`;
};

export const WeatherForecast = ({ weather, time }: { weather: WeatherType; time: number }) => {
  const [preview, setPreview] = useState<WeatherType>();
  const shown = preview ?? weather;
  const current = weatherDisplay(weather, time);
  const night = preview ? preview === 'meteor' : current.night;
  const forecast = [nextWeatherChange(time)];
  while (forecast.length < 3) forecast.push(nextWeatherChange(forecast[forecast.length - 1]));
  return <>
    <section className="weather-report">
      <h3><current.Icon size={20} />现在 · {current.label}<small>至 {timeLabel(forecast[0])}</small></h3>
      <div className="weather-upcoming" aria-label="接下来三个时段的天气">
        {forecast.map(at => {
          const { Icon, label } = weatherDisplay(getWeatherForDate(at), at);
          return <div key={at}><small>{timeLabel(at)}</small><Icon size={21} /><strong>{label}</strong></div>;
        })}
      </div>
    </section>
    <section className="weather-guide">
      <h3>{preview ? `预览 · ${weatherInfo[shown].label}` : '窗外实景'}
        {preview && <button type="button" className="text-button" onClick={() => setPreview(undefined)}>回到当前天气</button>}
      </h3>
      <svg width="600" height="180" viewBox="0 0 600 180" aria-hidden="true">
        <WeatherSky width={600} height={180} weather={shown} night={night} />
        <path d="M0 139Q95 49 182 118T371 117T600 140V180H0Z" fill={night ? '#485482' : '#94bd9e'} />
        <path d="M0 123Q113 116 212 154T420 148T600 132V180H0Z" fill={night ? '#334564' : '#679982'} />
        <WeatherAir width={600} height={180} weather={shown} />
      </svg>
      <div className="weather-picker" role="group" aria-label="预览天气，不影响游戏">
        {weatherTypes.map(type => <button type="button" key={type} aria-pressed={shown === type}
          onClick={() => setPreview(type === weather ? undefined : type)}>{weatherInfo[type].label}</button>)}
      </div>
      <div aria-live="polite">
        <p>{weatherInfo[shown].summary}</p>
        <p className="environment-garden-effect">果园 · {t(`ui.garden.weatherEffects.${shown}`)}</p>
      </div>
    </section>
  </>;
};
