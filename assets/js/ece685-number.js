/* One display rule for the ECE 685 pages: four significant figures. Models and answer checks keep full precision. */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ECE685Number = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const FIGURES = 4, superscripts = '⁰¹²³⁴⁵⁶⁷⁸⁹';

  // Whole numbers keep every digit: 4347.8 becomes 4348, not 4350.
  function round(value) {
    if (!Number.isFinite(value)) return value;
    value *= 1 + 1e-12; // Decimal ties such as 4.3695 round up despite their binary form.
    return Math.abs(value) >= 1000 ? Number(value.toFixed(0)) : Number(value.toPrecision(FIGURES));
  }

  function decimals(value) {
    const size = Math.abs(round(value));
    return size >= 1000 || size === 0 ? 0 : FIGURES - 1 - Number(size.toExponential().split('e')[1]);
  }

  const fixed = (value, digits, locale) => (Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value)
    .toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

  function scientific(value) {
    const [mantissa, exponent] = value.toExponential(FIGURES - 1).split('e');
    return mantissa + ' × 10' + (exponent < 0 ? '⁻' : '') + [...String(Math.abs(exponent))].map(digit => superscripts[digit]).join('');
  }

  // digits: fixed decimals, for counts and for results whose difference is the point of the exercise.
  // residual: show values that would otherwise count as rounding noise.
  function result(value, { digits, residual = false, locale = 'en-US' } = {}) {
    if (digits !== undefined) return fixed(value, digits, locale);
    if (value === 0 || (!residual && Math.abs(value) < 1e-9)) return '0';
    return Math.abs(round(value)) < 1e-4 ? scientific(value) : fixed(round(value), decimals(value), locale);
  }

  // Inputs read as entered, without trailing zeros.
  function input(value, { digits, locale = 'en-US' } = {}) {
    if (Math.abs(value) < 1e-9) return '0';
    return (digits === undefined ? round(value) : Number(value.toFixed(digits))).toLocaleString(locale, { maximumSignificantDigits: 15 });
  }

  return { round, decimals, result, input };
});
