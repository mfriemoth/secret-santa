const draw = document.querySelector('#draw');
const names = document.querySelector('#names');
const links = document.querySelector('#links');
const statusMessage = document.querySelector('#status');
const invitation = document.querySelector('#invitation');
const match = document.querySelector('#match');
const storageKey = `secret-santa:${location.pathname}`;

function parseNames(text) {
  const participants = text.split('\n').map(name => name.trim()).filter(Boolean);
  if (participants.length < 2) {
    throw new Error('Enter at least two names.');
  }
  const distinct = new Set(participants.map(name => name.normalize().toLowerCase()));
  if (distinct.size !== participants.length) {
    throw new Error('Use a different name or add an initial for each person.');
  }
  return participants;
}

function drawRecipients(participants) {
  const recipients = [...participants];
  do {
    for (let i = recipients.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [recipients[i], recipients[j]] = [recipients[j], recipients[i]];
    }
  } while (recipients.some((name, i) => name === participants[i]));
  return recipients;
}

function makeLink(name, recipient) {
  const bytes = new TextEncoder().encode(JSON.stringify([name, recipient]));
  const token = btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  return `${location.href.split(/[?#]/)[0]}#${token}`;
}

function readLink(token) {
  const binary = atob(token.replaceAll('-', '+').replaceAll('_', '/'));
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  const pair = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(name => typeof name === 'string' && name.trim())) {
    throw new Error('Invalid Secret Santa link.');
  }
  return pair;
}

function showInvitation(token) {
  let pair;
  try {
    pair = readLink(token);
  } catch {
    document.querySelector('#invalid').hidden = false;
    return;
  }
  document.querySelector('#greeting').textContent = `Hello, ${pair[0]}!`;
  invitation.hidden = false;
  document.querySelector('#reveal').onclick = () => {
    invitation.hidden = true;
    document.querySelector('#recipient').textContent = pair[1];
    match.hidden = false;
    document.querySelector('#hide').focus();
  };
  document.querySelector('#hide').onclick = () => {
    match.hidden = true;
    invitation.hidden = false;
    document.querySelector('#reveal').focus();
  };
}

function showLinks(entries, saved) {
  draw.hidden = true;
  links.hidden = false;
  statusMessage.textContent = saved
    ? 'This list is saved only in this browser.'
    : 'Storage unavailable. Copy all links before leaving this page.';
  const list = links.querySelector('ul');
  list.replaceChildren();
  for (const { name, url } of entries) {
    const row = document.querySelector('#link-row').content.cloneNode(true);
    const input = row.querySelector('input');
    const button = row.querySelector('button');
    row.querySelector('span').textContent = name;
    input.value = url;
    input.onclick = () => input.select();
    button.setAttribute('aria-label', `Copy link for ${name}`);
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText(url);
        button.textContent = 'Copied!';
      } catch {
        input.focus();
        input.select();
        button.textContent = 'Copy manually';
      }
    };
    list.append(row);
  }
  document.querySelector('#reset').onclick = () => {
    if (!confirm('Remove this list and start over? Links already sent will still work.')) {
      return;
    }
    if (saved) {
      localStorage.removeItem(storageKey);
    }
    links.hidden = true;
    draw.hidden = false;
    names.value = entries.map(entry => entry.name).join('\n');
    names.focus();
  };
}

draw.onsubmit = event => {
  event.preventDefault();
  const error = document.querySelector('#error');
  error.textContent = '';
  let participants;
  try {
    participants = parseNames(names.value);
  } catch (problem) {
    error.textContent = problem.message;
    names.focus();
    return;
  }
  const recipients = drawRecipients(participants);
  const entries = participants.map((name, i) => ({ name, url: makeLink(name, recipients[i]) }));
  try {
    localStorage.setItem(storageKey, JSON.stringify(entries));
  } catch {
    showLinks(entries, false);
    return;
  }
  showLinks(entries, true);
};

function showHost() {
  let entries;
  try {
    entries = JSON.parse(localStorage.getItem(storageKey));
  } catch {
    document.querySelector('#error').textContent = 'Could not load saved links.';
  }
  if (entries?.length) {
    showLinks(entries, true);
  } else {
    draw.hidden = false;
  }
}

if (location.hash) {
  showInvitation(location.hash.slice(1));
} else {
  showHost();
}
window.addEventListener('hashchange', () => location.reload());
