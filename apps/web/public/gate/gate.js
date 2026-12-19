const SESSION_PATH = '/gate/session';
const TESTER_KEY_HEADER = 'x-tester-key';
const HOME_PATH = '/';
const STATUS_UNAUTHORIZED = 401;
// Keys are plain ASCII. fetch throws on header values outside that range.
const PRINTABLE_ASCII_PATTERN = /^[!-~]+$/;

const MESSAGE = {
  WRONG_KEY: 'That key was not accepted. Check it and try again.',
  REFUSED: 'Too many attempts, or the site is unavailable. Wait five minutes and try again.',
  NETWORK: 'Could not reach the site. Check your connection and try again.',
};

const form = /** @type {HTMLFormElement} */ (document.getElementById('gate-form'));
const keyInput = /** @type {HTMLInputElement} */ (document.getElementById('tester-key'));
const message = /** @type {HTMLElement} */ (document.getElementById('gate-message'));

/**
 * Returns the message to show, or null if the key was accepted.
 * @param {string} testerKey
 */
const submitKey = async (testerKey) => {
  if (!PRINTABLE_ASCII_PATTERN.test(testerKey)) return MESSAGE.WRONG_KEY;
  try {
    const response = await fetch(SESSION_PATH, { headers: { [TESTER_KEY_HEADER]: testerKey } });
    if (response.ok) return null;
    return response.status === STATUS_UNAUTHORIZED ? MESSAGE.WRONG_KEY : MESSAGE.REFUSED;
  } catch {
    return MESSAGE.NETWORK;
  }
};

form.addEventListener('submit', async (submitEvent) => {
  submitEvent.preventDefault();
  message.textContent = '';
  const problem = await submitKey(keyInput.value.trim());
  if (problem === null) location.replace(HOME_PATH);
  else message.textContent = problem;
});
