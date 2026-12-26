import isNumber from 'is-number';

export function reading(value:unknown):number {
  if(!isNumber(value)||Number(value)<0)throw Error('Invalid meter reading');
  return Number(value);
}
