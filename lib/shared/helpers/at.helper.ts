/**
 * Reads an entry the caller knows is there: a symbology table indexed by a digit, a module
 * of a grid inside its bounds. `noUncheckedIndexedAccess` cannot see that, and a silent
 * `?? 0` would turn a broken invariant into a wrong symbol, so a miss throws instead.
 */
const at = <T>(values: ArrayLike<T>, index: number): T => {
  const value = values[index];
  if (value === undefined) {
    throw new RangeError(
      `@handijitcom/print: index ${index} is outside a table of ${values.length}`
    );
  }
  return value;
};

export { at };
