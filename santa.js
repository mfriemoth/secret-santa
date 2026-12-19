const draw = document.querySelector('#draw');
const names = document.querySelector('#names');
const links = document.querySelector('#links');
const statusMessage = document.querySelector('#status');
const invitation = document.querySelector('#invitation');
const match = document.querySelector('#match');
const storageKey = `secret-santa:${location.pathname}`;
const paddingSeparator = 0;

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

function makeLinks(participants, recipients, giftLimit) {
  const encoder = new TextEncoder();
  const encode = value => encoder.encode(JSON.stringify(value));
  const sizes = participants.map(name => encode(name).length);
  const longest = participants[sizes.indexOf(Math.max(...sizes))];
  const maxAssignmentSize = encode([longest, longest, giftLimit]).length;
  const baseUrl = location.href.split(/[?#]/)[0];

  return participants.map((name, i) => {
    const assignment = encode([name, recipients[i], giftLimit]);
    const paddingSize = 4 + maxAssignmentSize - assignment.length;
    const bytes = new Uint8Array(paddingSize + 1 + assignment.length);
    crypto.getRandomValues(bytes.subarray(0, paddingSize));
    bytes[paddingSize] = paddingSeparator;
    bytes.set(assignment, paddingSize + 1);
    const token = btoa(String.fromCharCode(...bytes))
      .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
    return { name, url: `${baseUrl}#${token}` };
  });
}

function readLink(token) {
  const binary = atob(token.replaceAll('-', '+').replaceAll('_', '/'));
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  const assignment = bytes.subarray(bytes.lastIndexOf(paddingSeparator) + 1);
  const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(assignment));
  if (!Array.isArray(data) || ![2, 3].includes(data.length)) {
    throw new Error('Invalid Secret Santa link.');
  }
  const [name, recipient, giftLimit] = data;
  if (![name, recipient].every(value => typeof value === 'string' && value.trim())) {
    throw new Error('Invalid participant name.');
  }
  if (giftLimit !== undefined && (!Number.isFinite(giftLimit) || giftLimit < 0.01)) {
    throw new Error('Invalid gift limit.');
  }
  return { name, recipient, giftLimit };
}

function showInvitation(token) {
  let assignment;
  try {
    assignment = readLink(token);
  } catch {
    document.querySelector('#invalid').hidden = false;
    return;
  }
  const { name, recipient, giftLimit } = assignment;
  document.querySelector('#greeting').textContent = `Hello, ${name}!`;
  if (giftLimit !== undefined) {
    const reminder = document.querySelector('#gift-reminder');
    reminder.querySelector('strong').textContent = giftLimit.toLocaleString('en-US', {
      style: 'currency', currency: 'USD', minimumFractionDigits: Number.isInteger(giftLimit) ? 0 : 2
    });
    reminder.hidden = false;
  }
  invitation.hidden = false;
  document.querySelector('#reveal').onclick = () => {
    invitation.hidden = true;
    document.querySelector('#recipient').textContent = recipient;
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
  const giftLimit = document.querySelector('#gift-limit').valueAsNumber;
  const entries = makeLinks(participants, recipients, giftLimit);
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
