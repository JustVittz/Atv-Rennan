export function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function isText(value, maxLength) {
  return typeof value === 'string' && value.length <= maxLength && value.trim().length > 0;
}

export function isTextList(value, minItems, maxItems, maxLength) {
  return Array.isArray(value) && value.length >= minItems && value.length <= maxItems
    && value.every((item) => isText(item, maxLength));
}

export function isScore(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
}
