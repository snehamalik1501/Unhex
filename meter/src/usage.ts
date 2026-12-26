import {reading} from './reading.js';

export function usage(start:unknown,end:unknown):number {
  const change=reading(end)-reading(start);
  if(change<0)throw Error('Reading decreased');
  return change;
}
