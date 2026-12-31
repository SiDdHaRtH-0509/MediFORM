/**
 * Escapes RegExp special characters so user-supplied strings are always matched literally.
 */
function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = escapeRegex;
