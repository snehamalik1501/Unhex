import lodash from 'lodash';

export function cartItems(ids: string[]) {
  return lodash.uniq(ids);
}

