/** Puts one id where another stands, as the app's list does with what is dragged over it. */
export function onto<T>(list: T[], from: T, to: T): T[] {
  const place = list.indexOf(to);
  const rest = list.filter((one) => one !== from);
  rest.splice(place, 0, from);
  return rest;
}
