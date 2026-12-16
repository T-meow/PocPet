import { t } from '../i18n';
import { DAILY_RESET_HOUR, getDailyResetDateKey } from './dailyReset';
import type { WeatherType } from './petTypes';
import { hashString } from './utils';

export const weatherTypes: readonly WeatherType[] = ['sunny', 'cloudy', 'rainy', 'breezy', 'foggy', 'rainbow', 'meteor'];

export const weatherInfo: Record<WeatherType, { label: string; summary: string }> = {
  sunny: {
    label: t('pet.weather.sunny.label'),
    summary: t('pet.weather.sunny.summary'),
  },
  cloudy: {
    label: t('pet.weather.cloudy.label'),
    summary: t('pet.weather.cloudy.summary'),
  },
  rainy: {
    label: t('pet.weather.rainy.label'),
    summary: t('pet.weather.rainy.summary'),
  },
  breezy: {
    label: t('pet.weather.breezy.label'),
    summary: t('pet.weather.breezy.summary'),
  },
  foggy: {
    label: t('pet.weather.foggy.label'),
    summary: t('pet.weather.foggy.summary'),
  },
  rainbow: {
    label: t('pet.weather.rainbow.label'),
    summary: t('pet.weather.rainbow.summary'),
  },
  meteor: {
    label: t('pet.weather.meteor.label'),
    summary: t('pet.weather.meteor.summary'),
  },
};

export const weatherTypeSet = new Set<WeatherType>(weatherTypes);

export const weatherHours = [DAILY_RESET_HOUR, 12, 19] as const;
export const isWeatherNight = (time: number) => {
  const hour = new Date(time).getHours();
  return hour < DAILY_RESET_HOUR || hour >= weatherHours[2];
};

export const nextWeatherChange = (time: number) => {
  const date = new Date(time);
  const next = weatherHours.find(hour => hour > date.getHours());
  return date.setHours(next ?? 24 + DAILY_RESET_HOUR, 0, 0, 0);
};

// Mix the date hash so adjacent days do not roll consecutive percentages.
const roll = (day: string, period: string) => {
  let n = hashString(`weather:${period}:${day}`);
  n = Math.imul(n ^ (n >>> 16), 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
  return ((n ^ (n >>> 16)) >>> 0) % 100;
};

const regularWeather = (n: number): WeatherType =>
  n < 32 ? 'sunny' : n < 57 ? 'rainy' : n < 75 ? 'cloudy' : n < 90 ? 'breezy' : 'foggy';

export const getWeatherForDate = (time: number): WeatherType => {
  const day = getDailyResetDateKey(time);
  if (isWeatherNight(time)) {
    return roll(day, 'stars') < 5 ? 'meteor' : regularWeather(roll(day, 'night'));
  }
  const morning = regularWeather(roll(day, 'morning'));
  if (new Date(time).getHours() < weatherHours[1]) return morning;
  if (morning === 'rainy' && roll(day, 'rainbow') < 20) return 'rainbow';
  return regularWeather(roll(day, 'afternoon'));
};

export const getOutdoorPlayMood = (weather: WeatherType) =>
  weather === 'rainbow' ? 18 : weather === 'sunny' ? 15 : 10;
