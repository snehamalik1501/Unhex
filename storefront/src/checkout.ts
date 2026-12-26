import { cartItems } from './cart.js';

export function checkout(ids: string[]) {
  return { items: cartItems(ids) };
}
